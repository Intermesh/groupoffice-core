import {btn, Component, Config, createComponent, Window} from "@intermesh/goui";
import {DetailPanel} from "./DetailPanel.js";
import {browseEntityFolder} from "./FilesDetailPanel.js";

/**
 * Button that opens the files folder of the entity in the {@link DetailPanel} it's in
 */
export class FilesButton extends Component {
	constructor() {
		super();

		let panel: DetailPanel;
		this.on("added", () => {
			panel = this.findAncestor(cmp => {
				return cmp instanceof DetailPanel;
			}) as DetailPanel;
		})

		this.items.add(btn({
			icon: "folder",
			handler: async () => {
				try {
					await browseEntityFolder(panel.entityName, panel.entity!.id);
					// reload the files panel
					void panel.reload();
				} catch (e) {
					void Window.error(e);
				}
			}
		}))
	}
}

export const filesbutton = (config?: Config<FilesButton>) => createComponent(new FilesButton(), config);
