import {
	BaseEntity,
	comp,
	Component,
	ComponentEventMap,
	DefaultEntity,
	EntityID,
	router,
	tbar,
	Toolbar,
	Window
} from "@intermesh/goui";
import {jmapds} from "../jmap/index.js";
import {extjswrapper} from "./ExtJSWrapper.js";
import {activeItem} from "../util/ActiveItem.js";
import {FilesDetailPanel} from "./FilesDetailPanel.js";
import {CreateModifyPanel} from "./CreateModifyPanel.js";
import {LinkDetail} from "./links/LinkDetail.js";

export interface DetailPanelEventMap<EntityType extends BaseEntity = DefaultEntity> extends ComponentEventMap {
	/**
	 * Fires when entity is loaded
	 */
	load: {entity: EntityType}

	/**
	 * Fires when the panel is reset
	 *
	 * @param detailPanel
	 */
	reset: {}

}


/**
 * Detail panel
 *
 * Used to show an entity when selected in the grid.
 */
export abstract class DetailPanel<EntityType extends BaseEntity = DefaultEntity> extends Component<DetailPanelEventMap<EntityType>> {
	protected titleCmp?: Component;
	public entity?: EntityType;
	public readonly scroller: Component;
	private detailView: any;
	public readonly toolbar: Toolbar;

	public constructor(public entityName:string) {
		super();

		// reload or reset on entity update or destroy
		jmapds(this.entityName).on("change", ( {changes}) => {
			if(this.entity) {
				const id = this.entity.id;

				// not working
				if (changes.updated && changes.updated.indexOf(id) > -1) {
					void this.load(this.entity.id!);
				}

				if (changes.destroyed && changes.destroyed.indexOf(id) > -1) {
					this.reset();

					// update router path
					const rPath = router.getPath();
					if(rPath.match("/" + id +"$")) {
						router.setPath(rPath.substring(0, rPath.length - (id+"").length - 1));
					}
				}
			}
		})

		this.baseCls = "detail";

		this.disabled = true;
		this.cls = "vbox";

		this.items.add(
			this.toolbar = this.createToolbar(),
			this.scroller = comp({flex: 1, cls: "scroll", hidden: true})
		);

	}

	private get legacyDetailView() {
		if (!this.detailView) {

			this.detailView = new go.detail.Panel({
				width: undefined,
				entityStore: go.Db.store(this.entityName),
				header: false,
				onChanges: () => undefined // don't handle onchanges as this component handles that
			});

			this.detailView.on("load", () => {
				this.detailView.doLayout();
			})

			this.scroller.items.add(extjswrapper({comp:this.detailView, syncHeight:false}));
		}

		return this.detailView;
	}

	protected addCustomFields() {
		// this.legacyDetailView.addCustomFields();
	}

	protected addLinks() {
		this.scroller.items.add(...LinkDetail.getAll());
	}
	protected addFiles() {
		// this.legacyDetailView.addFiles();

		this.scroller.items.add(new FilesDetailPanel(this.entityName))
	}

	protected addComments() {
		// this.legacyDetailView.addComments();
	}

	/**
	 * Add who created and who last modified the item, with a button for its history when the history module is
	 * available. See {@link CreateModifyPanel}.
	 */
	protected addHistory() {
		this.scroller.items.add(new CreateModifyPanel(this.entityName));
	}

	private createToolbar() {
		return tbar({
				cls: "border-bottom"
			},
			'->'
		);
	}

	set title(title: string) {
		super.title = title;

		if(this.titleCmp) {
			this.titleCmp.text = title;
		}
	}

	get title() {
		return super.title;
	}

	public async reload() {
		return this.load(this.entity!.id);
	}

	public async load(id: EntityID) {

		this.mask();

		try {
			await this.innerLoad(id);
			this.legacyOnLoad(id);

			// For AI assistants that need to know which item "this note" is. Reloads of the same item are skipped.
			const e = this.entity as Record<string, any>;
			activeItem.set(this.entityName, id, this.title || e.name || e.title || e.subject || "");

		} catch (e) {
			void Window.error(e);
		} finally {
			this.unmask();
		}

		return this;
	}

	private async innerLoad(id:EntityID) {
		this.entity = await jmapds<EntityType>(this.entityName).single(id);

		if(!this.entity) {
			throw "notfound";
		}

		this.scroller.hidden = false;
		this.disabled = false;
		this.fire("load", {entity: this.entity});

		this.scroller.items.forEach((i:any) => {
			if(i != this.detailView && i.onLoad) {
				i.onLoad(this.entity!, this);
			}
		})
	}


	public reset() {
		this.entity = undefined;
		this.title = "";

		if(this.detailView) {
			this.detailView.reset();
		}
		this.disabled = true;
		this.scroller.hidden = true;

		this.fire("reset", this);
	}

	protected legacyOnLoad(entityId:EntityID) {
		if(this.detailView) {
			this.detailView.currentId = entityId;;
			this.detailView.internalLoad(this.entity);
		}
	}
}