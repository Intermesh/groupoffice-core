import {btn, t, Window} from "@intermesh/goui";
import {SelectSearchPanel} from "../components/links/index.js";
import {entities} from "../Entities.js";


export class MainSearchWindow extends Window {
	private selectSearchPanel: SelectSearchPanel;
	constructor() {
		super();

		this.modal = true;
		this.title = t("Search")
		this.width = 800;
		this.height = 500;
		this.header = false;

		this.maximizable = true;
		this.resizable = true;

		this.items.add(
			this.selectSearchPanel = new SelectSearchPanel()
		);

		// The window has no header and fills the screen of a phone, where there is no overlay to click next to it
		this.selectSearchPanel.searchToolbar.items.insert(0, btn({
			cls: "for-small-device",
			icon: "arrow_back",
			title: t("Close"),
			handler: () => this.close()
		}));

		this.selectSearchPanel.resultTable.on("rowclick", ({storeIndex}) => {
			const record = this.selectSearchPanel.resultTable.store.get(storeIndex);
			if(record) {
				entities.get(record.entity).goto(record.entityId);
				this.close();
			}
		})

		this.on('focus', () => {
			this.selectSearchPanel.focus();
		});

		this.selectSearchPanel.on('select', ({record}) => {
			entities.get(record.entity).goto(record.entityId);
			this.close();
		});


	}

	/**
	 * Search for the text right away
	 *
	 * @param text The search text
	 */
	public search(text: string) {
		this.selectSearchPanel.setSearchText(text);
	}

	protected createModalOverlay() {
		const o = super.createModalOverlay();
		o.el.addEventListener("click", () => {
			this.close();
		})
		return o;
	}

}