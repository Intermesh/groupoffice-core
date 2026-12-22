import {EntityID, Window} from "@intermesh/goui";
import {entities} from "../../Entities";
import {DetailPanel} from "../DetailPanel";
import {extjswrapper} from "../ExtJSWrapper";


export class LinkDetailWindow extends Window {
	private detail?: DetailPanel;
	/**
	 * @param entityName
	 * @param filter The "filter" of the search entry of the item, for an entity with more than one link configuration
	 */
	constructor(private entityName:string, filter?: string) {
		super();

		this.closable = true;
		this.resizable = true;
		this.maximizable = true;
		this.collapsible = true;

		this.stateId = "go-link-detail-" + entityName;

		const link = entities.getLinkConfig(entityName, filter) ?? entities.get(entityName).links[0];

		this.title = link.title;

		this.detail = link.linkDetail();
		this.detail.flex = 1;

		if("getItemId" in this.detail) {
			this.items.add(extjswrapper({comp: this.detail, flex: 1}));
		} else {
			this.items.add(this.detail);
		}

		this.width = this.detail.width || 1000;
		this.height = this.detail.height || 700;
	}

	public load(id:EntityID) {
		return this.detail!.load(id);
	}
}