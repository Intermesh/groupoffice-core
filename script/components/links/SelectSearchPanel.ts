import {
	btn,
	checkbox,
	column,
	comp,
	Component, ComponentEventMap,
	datasourcestore,
	Format,
	t,
	table,
	tbar,
	TextField,
	textfield, Toolbar, WindowEventMap
} from "@intermesh/goui";
import {entityttypeable} from "../EntityTypeTable";
import {Search, searchDS} from "../../model/Link";
import {entities} from "../../Entities";
import {activateCard} from "../MobileCards.js";


export  interface SelectSearchPanelEventMap extends ComponentEventMap {
	select: {
		record: Search
	}
}

export class SelectSearchPanel extends Component<SelectSearchPanelEventMap> {

	public readonly entityTypeTable
	public readonly resultTable
	private searchField: TextField;

	/**
	 * The toolbar with the search field, for example to add a close button
	 */
	public readonly searchToolbar: Toolbar;

	/**
	 * Search while typing from this number of characters. Enter searches right away for any text.
	 */
	public static minChars = 3;

	private lastSearchText = "";

	/**
	 * Load the results for the text
	 *
	 * @param text The search text
	 * @param force Also search when the text didn't change. Otherwise the buffered input after enter would search twice.
	 */
	private search(text: string, force = false) {
		if(!force && text === this.lastSearchText) {
			return;
		}
		this.lastSearchText = text;
		this.resultTable.store.setFilter("search", {text});
		void this.resultTable.store.load();
	}

	/**
	 * Put the text in the search field and search right away
	 *
	 * @param text The search text
	 */
	public setSearchText(text: string) {
		this.searchField.value = text;
		this.search(text, true);
	}

	constructor(protected multiSelect: boolean = true) {
		super();

		// On small devices the results show first and a button above them opens the types to search in
		this.cls = "hbox fit mobile-cards";
		this.flex = 1;

		this.resultTable = this.createTable();

		this.resultTable.store.on("load", ({records}) => {
			if(records.length) {
				this.resultTable.rowSelection!.selectIndex(0);
			}
		})

		if(this.multiSelect) {
			this.resultTable.on("rowdblclick", ({storeIndex}) => {
				const record = this.resultTable.store.get(storeIndex);
				if(record) {
					this.fire("select", {record})
				}
			})
		} else {
			this.resultTable.on("rowclick", ({storeIndex}) => {
				const record = this.resultTable.store.get(storeIndex);
				if(record) {
					this.fire("select", {record})
				}
			})
		}

		let types: Component, results: Component;

		this.items.add(
			types = comp({cls: "vbox border-right", width: 180},
				tbar({cls: "border-bottom"},
					btn({
						cls: "for-small-device",
						icon: "arrow_back",
						title: t("Back"),
						handler: () => activateCard(results)
					}),
					checkbox({
						label: t("Select all")
					}).on("change", ({newValue}) => {
						newValue ? this.entityTypeTable.rowSelection!.selectAll() : this.entityTypeTable.rowSelection!.clear()
					})
				),
				comp({cls: "fit scroll", flex: 1},
					this.entityTypeTable = entityttypeable({
						rowSelectionConfig: {
							clickToAdd: true,
							multiSelect: true,
							listeners: {
								selectionchange: ({selected}) => {
									this.resultTable.store.setFilter("entityType", {entities: selected.map((r) => {
											return {name: r.record.entity,filter: r.record.filter};
										})})

									this.resultTable.store.load();
								}
							}
						}
					}, entities.getSearchLinkConfigs())
				)
			),

			results = comp({flex: 1, cls: "vbox active"},
				this.searchToolbar = tbar({cls: "border-bottom"},
					this.searchField = textfield({
						flex: 1,
						icon: "search",
						buttons: [
							btn({
								icon: "clear",
								handler: btn => {
									const tf = btn.findAncestorByType(TextField)!
									tf.reset()
									tf.focus();
								}
							})]
					})
						.on("input", ({value}) => {
							if(value === "" || value.trim().length >= SelectSearchPanel.minChars) {
								this.search(value);
							}
						}, {buffer: 300})
						.on("focus", ({target}) => {target.select()})
						.on("render", ({target}) => {
							target.el.addEventListener("keydown", (ev) => {
								if(ev.key == "ArrowDown") {
									this.resultTable.focus();
									ev.preventDefault();
									ev.stopPropagation();
								}
								if(ev.key == "Enter") {
									const record = this.resultTable.store.get(0);
									if(record) {
										this.fire("select", {record})
									}
									ev.preventDefault();
									ev.stopPropagation();
								}

								if(ev.key == "Enter") {
									// search right away, also when shorter than minChars
									ev.preventDefault();
									this.search(target.value, true);
								}

							})
						}),
					btn({
						cls: "for-small-device",
						icon: "filter_list",
						title: t("Types"),
						handler: () => activateCard(types)
					})
					),
				comp({
						flex: 1,
						cls: "scroll bg-lowest"
					},
					this.resultTable
				)
			)
		);

		this.on("focus", () => this.searchField.focus());

	}

	private createTable() {
		return table({
			scrollLoad: true,
			headers: false,
			style: {width: "100%"},
			rowSelectionConfig: {multiSelect: this.multiSelect},
			store: datasourcestore({
				dataSource: searchDS,
				sort: [{isAscending:false, property:"modifiedAt"}],
				queryParams: {
					limit: 20
				}
			}),

			columns: [

				column({
					id: "entity",
					sortable: false,
					width: 48,
					htmlEncode: false,
					renderer: (columnValue, record, td, table1, storeIndex, column1) => {

						const cfg = entities.getLinkConfig(columnValue, record.filter);
						return `<div title="${cfg?.title.htmlEncode()}" class="icon ${cfg?.iconCls}"</div>`;
					}
				})
				,
				column({
					header: t("Name"),
					id: "name",
					sortable: true,
					resizable: true,
					htmlEncode: false,
					renderer: (columnValue, record) => {
						return `<h3>${record.name.htmlEncode()}</h3><h4>${record.description.htmlEncode()}</h4><h5>${Format.smartDateTime(record.modifiedAt)}</h5>`
					}
				})


			]
		})
	}
}