import {
	BaseEntity,
	btn,
	Button,
	CardContainer,
	CardMenu,
	cardmenu,
	cards,
	comp,
	Component,
	datasourceform,
	DataSourceFormEventMap,
	DefaultEntity,
	EntityID,
	t,
	tbar,
	Toolbar,
	translate,
	Window,
	WindowEventMap
} from "@intermesh/goui";
import {sharepanel, SharePanel} from "../permissions";
import {jmapds} from "../jmap";
import {CreateLinkButton, createlinkbutton, LinkBrowseButton, linkbrowsebutton} from "./links/index";
import {Link} from "../model/Link";
import {customFields} from "../customfields/CustomFields";
import {FormFieldset} from "../customfields/FormFieldset";
import {entities} from "../Entities.js";


/**
 * @inheritDoc
 */
export interface FormWindowEventMap extends WindowEventMap {

	/**
	 * Fires when the window is shown and loaded with data. Also fires if the dialog is for creating new entities and
	 * not loaded.
	 *
	 * @param window
	 */
	ready: {currentId: EntityID|undefined}

	addlink: {entityName: string, entityId: EntityID}
}



export abstract class FormWindow<EntityType extends BaseEntity = DefaultEntity, EventMap extends FormWindowEventMap = FormWindowEventMap> extends Window<EventMap> {
	public readonly form;
	protected readonly cards: CardContainer;
	protected sharePanel?: SharePanel;
	protected bbar: Toolbar

	/**
	 * The first tab
	 *
	 * @protected
	 */
	protected readonly generalTab: Component;
	private cardMenu: CardMenu;
	protected readonly createLinkBtn: CreateLinkButton;

	/**
	 * Enable this for linkable entities. It will show a create link button for new items
	 */
	public hasLinks = false;
	protected submitBtn: Button;
	private readonly browseLinksBtn: LinkBrowseButton;

	protected closeOnSave = true;

	/**
	 * Constructor
	 *
	 * @param entityName Name of the entity for the datasource form
	 * @protected
	 */
	protected constructor(public entityName:string) {
		super();

		this.baseCls = "goui-window form-window";
		this.cls = "vbox";
		this.width = 460;
		this.height = 600;
		this.maximizable = true;
		this.resizable = true;
		this.collapsible = true;

		// The dialog of an entity of a module translates with that module, like the dialog of a note. Not for an entity
		// of core, like an e-mail template that a module edits: the default module is global, so it would stay core for the
		// rest of the page and texts of the module that aren't in core would no longer be translated. A text that a module
		// doesn't have falls back to core anyway.
		const e = entities.get(this.entityName);
		if (e.package !== "core") {
			translate.setDefaultModule(e.package, e.module);
		}

		this.items.add(
			this.form = datasourceform<EntityType>(
				{
					dataSource: jmapds(this.entityName),
					cls: "vbox",
					flex: 1,
					listeners: {
						save: () => {
							if(this.closeOnSave)
								this.close();
						},

						invalid: ({target}) => {

							const invalid = target.findFirstInvalid();

							if (invalid) {
								const tab = invalid.findAncestor(cmp => {
									return cmp.el.classList.contains('card-container-item');
								});
								if (tab) {
									tab.show();
								}
								invalid.focus();
							}
						}
					}
				}
				,

				this.cardMenu = cardmenu(),

				this.cards = cards({flex: 1},

					this.generalTab = comp({
							cls: "scroll fit",
							title: t("General")
						}
					)
				),

				this.bbar = tbar({cls: "border-top"},
					this.createLinkBtn = createlinkbutton({
						hidden: true
					}),

					this.browseLinksBtn = linkbrowsebutton({
						hidden: true
					}),
					"->",
					this.submitBtn = btn({
						type: "submit",
						text: t("Save")
					})
				)
			)
		)

		// fire the ready event if not loading the form with data. If it's loading then the ready event will fire
		// on the form load event.
		this.on("show", () => {
			return this.onShow();
		})

		this.on("beforeclose", ({byUser}) => {
			return this.onBeforeClose(byUser);
		})

	}

	protected onBeforeClose(byUser: boolean) {
		if(!byUser) {
			return true;
		}
		if(this.form.isModified()) {
			console.log(this.form.modified);
			Window.confirm(t("Are you sure you want to close this window and discard your changes?")).then((confirmed) => {
				if(confirmed) {
					this.internalClose();
				}
			});

			return false;
		}
	}

	protected onShow() {

		this.cardMenu.hidden = this.cards.items.count() < 2;

		// do a setTimeout so currentId is set if win.show().load() is called in that order.
		setTimeout(() => {
			if (!this.form.currentId) {
				if(this.hasLinks) {
					this.createLinkBtn.show();
				}
				// focus form for new entities and not for existing ones.
				this.form.focus();
				this.fire("ready", {currentId: this.form.currentId});
			} else {
				this.createLinkBtn.hide();
				if(this.hasLinks) {
					this.browseLinksBtn.setEntity(this.entityName, this.form.currentId);
					this.browseLinksBtn.show();
				}
			}
		});
	}

	/**
	 * Add a share panel to set permissions
	 */
	protected addSharePanel() {
		this.sharePanel = sharepanel({
			cls: "fit",
			listeners: {
				show: () => {
					this.sharePanel!.load();
				}
			}
		});
		this.cards.items.add(this.sharePanel);

		this.on("ready", () => {
			this.sharePanel!.setEntity(this.entityName, this.form.currentId);
		})

	}

	public async load(id: EntityID) {

		this.mask();

		try {
			await this.form.load(id);
			this.fire("ready", {currentId: this.form.currentId});
		} catch (e) {
			void Window.error(e + "");
		} finally {
			this.unmask();
		}

		return this;
	}


	protected addCustomFields() {

		const fieldsets = customFields.getFieldSets(this.entityName).map(fs => new FormFieldset(fs))

		fieldsets.forEach((fs) => {
			if (fs.fieldSet.isTab) {
				fs.title = fs.fieldSet.name;
				fs.legend = "";
				this.cards.items.add(fs);
			} else {
				this.generalTab.items.add(fs);
			}
		}, this);
	}


	/**
	 * Adds a link between two entities on save.
	 *
	 * @param entityName - The name of the target entity.
	 * @param  entityId - The ID of the target entity.
	 */

	public addLinkOnSave(entityName:string, entityId:string) {

		if(this.createLinkBtn) {
			this.createLinkBtn.show();
			this.createLinkBtn.createLinkField.value = [{entityId: entityId, entityName: entityName}]
		} else {

			const onSave = ({data}:DataSourceFormEventMap["save"]) => {
				const link = {
					"toId": entityId,
					"toEntity": entityName,
					"fromId": data.id,
					"fromEntity": this.entityName
				}

				jmapds<Link>("Link").create(link).catch((e) => {
					void Window.error(e);
				})
			};

			this.form.on("save", onSave, {once: true});

			this.on("close", () => {
				// set timeout because close will fire before the save listeners above are fired.
				setTimeout(() => {
					this.form.un("save", onSave);
				})
			})
		}

		this.fire("addlink", {entityName, entityId});
	}

}