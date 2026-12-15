import {
	ArrayUtil,
	autocompletechips,
	checkbox,
	CheckboxColumn,
	checkboxcolumn,
	checkboxselectcolumn,
	column,
	DataSourceStore,
	datasourcestore,
	store,
	t,
	table,
	Table
} from "@intermesh/goui";
import {moduleDS} from "../../../Modules.js";

export class GroupModuleTable extends Table<DataSourceStore> {
	private groupId: string | undefined;

	/**
	 * Changed permissions of this group per module id, saved with the group in {@link save()}. Null removes the
	 * permission.
	 */
	private pending: Record<string, any | null> = {};

	/**
	 * The permission of this group for a module, with the unsaved changes
	 */
	private entry(record: any): any {
		const moduleId = record.moduleId ?? record.id;
		if (moduleId in this.pending) {
			return this.pending[moduleId] ?? undefined;
		}
		return record.permissions ? record.permissions[this.groupId ?? "null"] : undefined;
	}

	constructor() {
		const moduleStore = datasourcestore({
			dataSource: moduleDS,
			onBeforeLoad: records => {

				records = ArrayUtil.multiSort(records, [{
					property: "title"
				}])

				records = records.sort((a, b) => {
					const groupKey = this.groupId ?? "null";
					const checkedA = (a.permissions && a.permissions[groupKey]) ? 1 : 0, checkedB = (b.permissions && b.permissions[groupKey]) ? 1 : 0;

					return checkedB - checkedA;
				})
				return records;
			}
		});

		const columns = [
			column({
				id: "title",
				header: t("Name")
			}),
			column({
				id: "localizedPackage",
				header: t("Package")
			}),
			column({
				id: "permissions",
				header: t("Permissions"),
				width: 500,
				renderer: (columnValue, record, td) => {
					const entry = this.entry(record);
					const moduleId = record.moduleId ?? record.id;

					if (!entry) {
						return "-";
					}

					if (this.groupId == "1") {
						const allRights = Object.keys(entry.rights)
							.filter(r => r !== 'mayRead' && entry.rights[r])
							.map(r => t(r, record.package, record.name));
						return allRights.length ? allRights.join(', ') : t("Use");
					}
					const rightKeys = (record.rights as string[]).filter(r => r !== 'mayRead');

					const field = autocompletechips({
						list: table({
							headers: false,
							store: store({
								data: rightKeys.map(name => ({
									id: name,
									name: t(name, record.package, record.name)
								}))
							}),
							columns: [
								checkboxselectcolumn(),
								column({id: "name", sortable: false, resizable: false})
							],
							rowSelectionConfig: {multiSelect: true}
						}),
						value: rightKeys.filter(name => !!entry.rights[name]),
						chipRenderer: (chip, value) => {
							chip.text = t(value, record.package, record.name);
						},
					});

					field.on("change", ({newValue}) => {
						const rights: Record<string, boolean> = {...entry.rights};
						for (const key of rightKeys) {
							rights[key] = (newValue as string[]).includes(key);
						}
						this.pending[moduleId] = {...entry, rights};
					});

					return field;
				}
			}),
			checkboxcolumn({
				id: "selected",
				header: t("Enabled"),
				width: 40,
				resizable: false,
				sortable: false,

				renderer: (val, record, td, table, rowIndex, col) => {
					const checked = !!this.entry(record);
					const disabled = record.package === "core" && this.groupId === "2";

					return checkbox({
						value: checked,
						disabled: disabled,
						listeners: {
							change: ({target, newValue}) => {
								const moduleId = record.moduleId ?? record.id;
								this.pending[moduleId] = newValue ? (this.entry(record) ?? {rights: {}}) : null;

								(col as CheckboxColumn).fire("change", {
									checkbox: target,
									checked: newValue,
									record,
									storeIndex: rowIndex
								});

								// Show or hide the rights of the module
								this.rerender();
							}
						}
					});
				}
			}),
		];

		super(moduleStore, columns);
	}

	public load(groupId: string) {
		this.groupId = groupId;
		this.pending = {};

		void this.store.load();
	}

	/**
	 * Save the changed permissions, after the group was saved so a new group has its id
	 */
	public async save(groupId: string) {
		const moduleIds = Object.keys(this.pending);
		if (!moduleIds.length) {
			return;
		}

		// Fresh permissions, other groups may have changed meanwhile
		const modules = await moduleDS.get(moduleIds);
		for (const mod of modules.list) {
			const permissions = {...(mod.permissions ?? {})};
			const entry = this.pending[mod.id];
			if (entry) {
				permissions[groupId] = entry;
			} else {
				delete permissions[groupId];
			}
			await moduleDS.update(mod.id, {permissions});
		}

		this.pending = {};
		this.groupId = groupId;
		void this.store.reload();
	}
}