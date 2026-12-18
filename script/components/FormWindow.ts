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
	Format,
	FunctionUtil,
	t,
	ThrottledFunction,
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
import {FormDraft} from "./FormDraft.js";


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
	 * Keep unsaved changes in the browser while the user works, so they can be restored after a browser crash or a
	 * tab that was closed by accident.
	 *
	 * The changes are saved while typing and when the page is hidden. When the dialog opens again for the same item, or
	 * for a new item, it asks to restore them. Saving or closing the dialog removes them, and so does logging out on purpose. The logout after inactivity keeps them.
	 * Password fields are never stored. Override {@link getDraftValues()} to leave out other sensitive values.
	 */
	protected draftRecovery = false;

	private draft?: FormDraft;
	private draftSaver?: ThrottledFunction<() => void>;
	private draftInterval?: ReturnType<typeof setInterval>;
	private draftTouched = false;
	private draftStored = false;
	private lastDraftJson?: string;
	private loadedModifiedAt?: string;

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

		this.form.on("load", ({data}) => {
			this.loadedModifiedAt = (data as any)?.modifiedAt;
		});

		this.on("ready", () => {
			void this.startDraftRecovery();
		});

		this.form.on("save", () => {
			if(this.draft) {
				this.draft.remove();
				// a new item has an id now, when the window stays open
				this.draft = new FormDraft(this.entityName, this.form.currentId);
				this.draftStored = false;
				this.lastDraftJson = undefined;
				this.draftTouched = false;
			}
		});

		// Closing on purpose discards the draft. A crash or closed tab doesn't fire this.
		this.on("close", () => {
			this.stopDraftRecovery(true);
		});
	}

	/**
	 * The values to store in the draft. Returns the modified values without password fields.
	 *
	 * Override this to leave out sensitive values. Return undefined to store nothing and remove the stored draft.
	 */
	protected getDraftValues(): Record<string, any> | undefined {
		const values: Record<string, any> = this.form.modified;
		this.form.findFields().forEach(field => {
			if(field.name && (field as any).type === "password") {
				delete values[field.name];
			}
		});
		return values;
	}

	/**
	 * Put the values of a draft in the form. Fields that no longer exist are skipped.
	 *
	 * @param values The stored values of {@link getDraftValues()}
	 */
	protected restoreDraft(values: Record<string, any>): void | Promise<void> {
		for(const name in values) {
			const field = this.form.findFields(name)[0];
			if(field) {
				field.value = values[name];
			}
		}
	}

	private async startDraftRecovery() {
		if(!this.draftRecovery) {
			return;
		}

		this.stopDraftRecovery(false);

		const draft = this.draft = new FormDraft(this.entityName, this.form.currentId);
		const saved = draft.get();
		if(saved) {
			let text = t("Changes from {date} were not saved. Do you want to restore them?")
				.replace("{date}", Format.smartDateTime(new Date(saved.savedAt)));
			if(saved.modifiedAt && this.loadedModifiedAt && saved.modifiedAt !== this.loadedModifiedAt) {
				text += " " + t("This item was changed after that.");
			}

			const restore = await Window.confirm(text, t("Restore unsaved changes"));
			if(this.draft !== draft) {
				// closed or loaded again in the meantime
				return;
			}
			if(restore) {
				await this.restoreDraft(saved.values);
				if(this.draft !== draft) {
					return;
				}
				this.draftStored = true;
				this.draftTouched = true;
			} else {
				draft.remove();
			}
		}

		this.draftSaver = FunctionUtil.throttle(1000, 5000, () => this.saveDraft());

		// "input" fires on every keystroke, also in an HTML editor. "change" covers selects and checkboxes.
		this.form.el.addEventListener("input", this.onDraftInput);
		this.form.el.addEventListener("change", this.onDraftInput);
		this.el.addEventListener("pointerdown", this.onDraftTouch, true);
		this.el.addEventListener("keydown", this.onDraftTouch, true);

		// Values set from code, like a pick from a combo list, don't fire DOM events in the form
		this.draftInterval = setInterval(() => {
			if(this.draftTouched) {
				this.saveDraft();
			}
		}, 10000);

		document.addEventListener("visibilitychange", this.onDraftPageHide);
		window.addEventListener("pagehide", this.onDraftPageHide);
	}

	private stopDraftRecovery(remove: boolean) {
		if(!this.draft) {
			return;
		}

		this.draftSaver?.cancel();
		clearInterval(this.draftInterval);
		this.form.el.removeEventListener("input", this.onDraftInput);
		this.form.el.removeEventListener("change", this.onDraftInput);
		this.el.removeEventListener("pointerdown", this.onDraftTouch, true);
		this.el.removeEventListener("keydown", this.onDraftTouch, true);
		document.removeEventListener("visibilitychange", this.onDraftPageHide);
		window.removeEventListener("pagehide", this.onDraftPageHide);

		if(remove) {
			this.draft.remove();
		}
		this.draft = undefined;
		this.draftSaver = undefined;
		this.draftTouched = false;
		this.draftStored = false;
		this.lastDraftJson = undefined;
	}

	private onDraftInput = () => {
		this.draftTouched = true;
		this.draftSaver?.();
	}

	private onDraftTouch = () => {
		this.draftTouched = true;
	}

	private onDraftPageHide = () => {
		if(document.visibilityState === "hidden" && this.draftTouched) {
			this.draftSaver?.cancel();
			this.saveDraft();
		}
	}

	private saveDraft() {
		if(!this.draft) {
			return;
		}

		const values = this.getDraftValues();
		if(!values || !Object.keys(values).length) {
			if(this.draftStored) {
				this.draft.remove();
				this.draftStored = false;
				this.lastDraftJson = undefined;
			}
			return;
		}

		const json = JSON.stringify(values);
		if(json === this.lastDraftJson) {
			return;
		}

		if(this.draft.save(values, this.loadedModifiedAt)) {
			this.draftStored = true;
			this.lastDraftJson = json;
		}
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