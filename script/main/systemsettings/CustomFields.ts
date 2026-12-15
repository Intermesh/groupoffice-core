import {AbstractSystemSettingsPanel} from "./AbstractSystemSettingsPanel.js";
import {ArrayUtil, btn, column, store, Store, t, table} from "@intermesh/goui";
import {EntityDialog} from "../../customfields/index.js";
import {modules} from "../../Modules.js";
import {entities} from "../../Entities.js";
import {adminOrCoreRight, systemSettingsPanels} from "./SystemSettingsWindow.js";

interface EntityWithCustomfields {
	entityName: string,
	entityTitle: string,
	moduleTitle: string
}

class CustomFields extends AbstractSystemSettingsPanel {

	private readonly store: Store<EntityWithCustomfields>
	constructor() {
		super("customfields", t("Custom fields"), "storage");

		this.store = store<EntityWithCustomfields>({});

		this.title = t("Custom fields");
		// this.stateId = "customfields";

		this.cls = "scroll fit";

		this.items.add(
			table({
				store: this.store,
				cls: "bg-lowest",
				rowSelectionConfig: {
					multiSelect: false
				},
				listeners: {
					rowdblclick: ({storeIndex}) => {
						const dlg = new EntityDialog();
						void dlg.load(this.store.get(storeIndex)!.entityName);
						dlg.show();
					}
				},
				columns: [
					column({
						id: "entityTitle",
						header: t("Name"),
						hidable: false,
						sortable: false
					}),
					column({
						id: "moduleTitle",
						header: t("Module"),
						sortable: false,
						width: 200
					}),
					column({
						id: "edit",
						sticky: true,
						sortable: false,
						width: 50,
						renderer: (columnValue, record, td, table1, storeIndex) => {
							return btn({
								icon: "edit",
								handler: () => {
									const dlg = new EntityDialog();
									void dlg.load(record.entityName);
									dlg.show();
								}
							});
						}
					})
				]
			})
		);

		this.on("show", () => {
			void this.load();
		})
	}

	public async load() {
		const tableData: EntityWithCustomfields[] = [];

		// Not the entities of disabled modules
		const mods = modules.getAvailable();

		for (const mod of mods) {
			for (const entityName in mod.entities) {
				if(!entities.exists(entityName.toString())) {
					// console.warn(`${entityName.toString()} not found`)
					continue;
				}
				const entity = entities.get(entityName.toString());

				if (entity.supportsCustomFields) {
					const cfEntity: EntityWithCustomfields = {
						entityName: entity.name,
						entityTitle: entity.title,
						moduleTitle: mod.title || mod.name
					}

					tableData.push(cfEntity);
				}
			}
		}
		// Replace, because it loads when the window loads and again when the page is shown
		this.store.loadData(ArrayUtil.multiSort(tableData, [{property: "entityTitle"}, {property: "moduleTitle"}]), false);
	}

}


systemSettingsPanels.add(CustomFields, adminOrCoreRight("mayChangeCustomFields"));