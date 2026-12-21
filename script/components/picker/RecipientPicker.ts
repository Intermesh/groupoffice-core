import {
	btn,
	Button,
	cardmenu,
	cards,
	checkboxselectcolumn,
	column,
	comp,
	Component,
	DataSourceStore,
	datasourcestore,
	EntityID,
	h3,
	splitter,
	t,
	Table,
	tbar,
	Window,
	WindowEventMap
} from "@intermesh/goui";
import {groupDS, principalDS} from "../../auth/index.js";
import {ExtJSWrapper} from "../ExtJSWrapper.js";
import {jmapds} from "../../jmap/index.js";
import {SlideOutWest} from "../SlideOutWest.js";


/**
 * A card of the {@link RecipientPicker}. A module can add one with {@link RecipientPicker.addType}.
 */
export interface RecipientPickerComponent extends Component {
	/**
	 * Get all results. When not implemented the "Add all results" button is hidden.
	 */
	getAll?(): Promise<Recipient[]>;
	getSelected(): Recipient[] | Promise<Recipient[]>;
}

export interface Recipient {
	id: EntityID;
	name: string;
	email: string | undefined;
	avatarId: string | undefined;
	entity:string;
}

interface RecipientPickerEventMap extends WindowEventMap {
	select: {
		recipients: Recipient[]
	}
}

/**
 * A contact as recipient
 *
 * @param contact The contact, with at least the properties id, name, photoBlobId and emailAddresses
 * @param email The e-mail address to use. Without it the first address of the contact is used.
 */
export function contactToRecipient(contact:any, email?: string) : Recipient {
	return {
		entity: "Contact",
		id: "Contact:"+contact.id,
		avatarId: contact.photoBlobId,
		name: contact.name,
		email: email ?? contact.emailAddresses?.[0]?.email,
	}
}

/**
 * Selects the contacts or users of address lists from the newsletters module
 */
export class AddressListPicker extends ExtJSWrapper implements RecipientPickerComponent {
	/**
	 * @param entityName "Contact" or "User"
	 */
	constructor(private readonly entityName: "Contact" | "User") {
		const panelCls = entityName == "Contact" ?
			go.modules.business.newsletters.SelectContactDialogPanel :
			go.modules.business.newsletters.SelectUserDialogPanel;

		// no title so the ExtJS panel doesn't render a header inside the card
		super(new panelCls({title: undefined}));

		this.title = panelCls.prototype.title;
		this.cls = "fit";

		// the ExtJS panel calls dialog.addSelection() on double click
		this.extJSComp.dialog = {
			addSelection: async () => {
				const dlg = this.findAncestorByType(RecipientPicker)!;
				dlg.fire("select", {recipients: await this.getSelected()});
				dlg.close();
			}
		};
	}

	async getSelected(): Promise<Recipient[]> {
		const ids: string[] = await this.extJSComp.addSelection();
		if(!ids.length) {
			return [];
		}

		if(this.entityName == "Contact") {
			return jmapds("Contact").get(ids).then(r => r.list.map(c => contactToRecipient(c)));
		}

		return principalDS.get(ids).then(r => r.list.map(p => ({
			entity: "User",
			id: p.id,
			avatarId: p.avatarId,
			name: p.name,
			email: p.email
		})));
	}
}

export class RecipientPicker extends Window<RecipientPickerEventMap> {

	private static readonly addedTypes: (new () => RecipientPickerComponent)[] = [];

	/**
	 * Adds a card to the pickers with the default types. Modules use it for the people they hold, like the address book
	 * module for contacts. Call it when the module loads.
	 *
	 * @param type The class of the card
	 */
	public static addType(type: new () => RecipientPickerComponent) {
		RecipientPicker.addedTypes.push(type);
	}

	/**
	 * The default picker cards: users, the cards that modules added with {@link addType} and the address lists of the
	 * newsletters module if available
	 */
	public static defaultTypes(): (new () => RecipientPickerComponent)[] {
		const types: (new () => RecipientPickerComponent)[] = [UserPicker, ...RecipientPicker.addedTypes];
		// go.Modules (ExtJS) instead of modules from Modules.ts, which imports the components and would make a circular import
		if(go.Modules.isAvailable("business", "newsletters")) {
			types.push(
				class extends AddressListPicker { constructor() { super("Contact"); } },
				class extends AddressListPicker { constructor() { super("User"); } }
			);
		}
		return types;
	}

	private cards;
	constructor(types: (new () => RecipientPickerComponent)[] = RecipientPicker.defaultTypes()) {
		super();

		this.modal = true;
		this.width = 800;
		this.height = 600;
		this.resizable = true;
		this.collapsible = true;
		this.maximizable = true;

		this.title = t("Select people");

		// A closed window keeps its children. Destroy the ExtJS panels, or their drag and drop targets stay registered,
		// like the split bar of the address book, and break later drags.
		this.on("close", () => {
			this.findChildrenByType(ExtJSWrapper).forEach(w => w.extJSComp.destroy());
		});

		let addAllBtn: Button;

		this.items.add(
			cardmenu(),

			this.cards = cards({flex: 1,
					listeners: {
						cardchange: () => {
							addAllBtn.hidden = !(this.cards.activeItemComponent as RecipientPickerComponent).getAll;
						}
					}
				},
				...types.map(type => new type),
				),

			tbar({cls: "border-top"},
				"->",

				addAllBtn = btn({
					text: t("Add all results"),
					cls: "filled primary",
					handler: async ()=> {

						const recipients = await (this.cards.activeItemComponent as RecipientPickerComponent).getAll!();

						const confirmed = await Window.confirm(t("Are you sure you want to select all {count} results?").replace('{count}', recipients.length), t("Confirm"));
						if(!confirmed) {
							return;
						}

						this.fire("select", {recipients});
						this.close();
					}
				}),

				btn({
					text: t("Add selection"),
					cls: "filled primary",
					handler: async ()=>{
						const recipients = await (this.cards.activeItemComponent as RecipientPickerComponent).getSelected();

						this.fire("select", {recipients});
						this.close();
					}
				})
				)
		)
		// cardchange doesn't fire for the first card
		addAllBtn.hidden = !(this.cards.activeItemComponent as RecipientPickerComponent | undefined)?.getAll;
	}
}

class GroupTable extends Table<DataSourceStore<typeof groupDS>> {
	constructor() {
		super(
			datasourcestore({
				dataSource: groupDS,
				sort: [{property:"name"}],
				filters: {
					default: {
						hideUsers: true
					}
				},
			}),
			[
				checkboxselectcolumn(),
				column({id: "name", header: t("Name")}),
			]
		);
		this.scrollLoad = true;
		this.rowSelectionConfig = {multiSelect: true};

		this.on("render", () => {
			void this.store.load();
		})
	}
}

class UserTable extends Table<DataSourceStore<typeof principalDS>> {
	constructor() {
		super(
			datasourcestore({
				dataSource: principalDS,
				filters: {
					default: {entity: "User"}
				},
				sort: [{property:"displayName"}]
			}),
			[
				checkboxselectcolumn(),
				column({id: "name", header: t("Name")}),
				column({id: "email", header: t("E-mail")}),
			]
		);


		this.rowSelectionConfig = {multiSelect: true};
		this.scrollLoad = true;

		this.on("render", () => {
			void this.store.load();
		})
	}
}

export class UserPicker extends Component implements RecipientPickerComponent {

	private readonly table;
	constructor() {
		super();

		this.cls = "fit hbox";
		this.title = t("Users");

		this.table = new UserTable()

		const groupTable = new GroupTable();
		groupTable.rowSelection!.on("selectionchange", ({selected}) => {
			const groupIds = selected.map(r => r.id);
			void this.table.store.setFilter("groupId", groupIds.length ? {groupId: groupIds} : undefined).load();
		})

		// On small devices the groups to filter on slide over the users
		const slideOut = new SlideOutWest(this);

		this.items.add(
			slideOut.west = comp({cls: "vbox", width: 300},
				tbar({cls: slideOut.deviceCls + " border-bottom"},
					h3(t("Groups")),
					"->",
					slideOut.closeButton()
				),
				comp({flex: 1, cls: "scroll bg-lowest"}, groupTable)
			),
			splitter({
				resizeComponent: s => s.previousSibling()!
			}),
			comp({flex: 1, cls: "vbox"},
				tbar({cls: slideOut.deviceCls + " border-bottom"},
					"->",
					slideOut.openButton({icon: "group", text: t("Groups"), title: t("Groups")})
				),
				comp({flex: 1, cls: "scroll bg-lowest"}, this.table)
			)
		)
	}

	public async getAll(): Promise<Recipient[]> {

		const p = structuredClone(this.table.store.queryParams);
		delete p.limit;
		delete p.position;

		const r = await principalDS.query(p);
		return principalDS.get(r.ids).then(r => r.list.map(r => Object.assign(r, {entity: "User"})));
	}

	public getSelected() : Recipient[] {
		return this.table.rowSelection!.getSelected().map(r => {
			return {
				entity: "User",
				id: r.id,
				avatarId: r.record.avatarId,
				name: r.record.name,
				email: r.record.email,
			}
		});
	}
}