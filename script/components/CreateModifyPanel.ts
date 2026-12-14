import {avatar, BaseEntity, collapsebtn, comp, Component, EntityID, Format, t, tbar, Toolbar} from "@intermesh/goui";
import {principalDS} from "../auth/index.js";
import {client} from "../jmap/index.js";

/**
 * The properties an item may have. Items without createdBy can have ownedBy.
 */
export type CreateModifyEntity = BaseEntity & {
	createdBy?: EntityID | null
	ownedBy?: EntityID | null
	modifiedBy?: EntityID | null
	createdAt?: string
	modifiedAt?: string
}

/**
 * Makes a button for the toolbar of a {@link CreateModifyPanel}, or nothing, for example without access to the module.
 */
export type CreateModifyButtonFactory = (panel: CreateModifyPanel) => Component | undefined;

/**
 * Who created and who last modified an item, in a detail panel. See {@link DetailPanel.addHistory}.
 *
 * Modules add buttons to its toolbar with {@link CreateModifyPanel.addButton}, like the history module.
 */
export class CreateModifyPanel extends Component {

	private static buttonFactories: CreateModifyButtonFactory[] = [];

	/**
	 * Add a button to the toolbar of every panel made after this
	 *
	 * @param factory Called for each panel
	 */
	public static addButton(factory: CreateModifyButtonFactory) {
		this.buttonFactories.push(factory);
	}

	public readonly toolbar: Toolbar;
	private readonly body: Component;

	/**
	 * The item that is shown
	 */
	public entity?: CreateModifyEntity;

	private loadCount = 0;

	/**
	 * @param entityName The name of the entity, like "Note"
	 */
	constructor(public readonly entityName: string) {
		super();

		this.stateId = "create-modify-detail";
		this.cls = "card";

		this.body = comp({cls: "hbox pad gap create-modify"});

		this.toolbar = tbar({},
			comp({
				tagName: "h3",
				text: t("Info")
			}),
			"->"
		);

		for (const factory of CreateModifyPanel.buttonFactories) {
			const button = factory(this);
			if (button) {
				this.toolbar.items.add(button);
			}
		}

		this.toolbar.items.add(collapsebtn({target: this.body}));

		this.items.add(this.toolbar, this.body);
	}

	public async onLoad(entity: CreateModifyEntity) {
		this.entity = entity;
		const loadCount = ++this.loadCount;

		const createdBy = entity.createdBy ?? entity.ownedBy,
			modifiedBy = entity.modifiedBy;

		const ids = [createdBy, modifiedBy].filter(id => id !== undefined && id !== null) as EntityID[];
		let principals: any[] = [];
		try {
			principals = ids.length ? (await principalDS.get(ids)).list : [];
		} catch (e) {
			// the names show as unknown
			console.error(e);
		}

		if (loadCount != this.loadCount) {
			// another item was loaded meanwhile
			return;
		}

		const find = (id: EntityID | null | undefined) => principals.find(p => p.id == id);

		this.body.items.replace(
			...this.person(t("Created"), entity.createdAt, createdBy, find(createdBy)),
			...this.person(t("Modified"), entity.modifiedAt, modifiedBy, find(modifiedBy))
		);
	}

	/**
	 * The avatar with the name, and the label with the date below it. An item without the user property, like an
	 * article without modifiedBy, shows only the label and the date. Nothing without both.
	 */
	private person(label: string, date: string | undefined, userId: EntityID | null | undefined, principal: any): Component[] {
		const withUser = userId !== undefined;
		if (!withUser && !date) {
			return [];
		}

		const name = principal ? principal.name : t("Unknown user");
		return [comp({cls: "hbox gap create-modify-person", flex: 1},
			...(withUser ? [
				avatar({
					displayName: name,
					backgroundImage: principal?.avatarId ? client.downloadUrl(principal.avatarId) : undefined
				})
			] : []),
			comp({cls: "create-modify-text"},
				...(withUser ? [comp({text: name})] : []),
				comp({cls: "create-modify-label", text: label + (date ? ": " + Format.dateTime(date) : "")})
			)
		)];
	}
}
