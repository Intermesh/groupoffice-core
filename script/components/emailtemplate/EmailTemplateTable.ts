import {btn, column, DataSourceStore, datasourcestore, menu, menucolumn, t, Table} from "@intermesh/goui";
import {EmailTemplate, emailTemplateDS} from "./index";
import {JmapDataSource} from "../../jmap";
import {EmailTemplateDialog} from "./EmailTemplateDialog";

export class EmailTemplateTable extends Table<DataSourceStore<JmapDataSource<EmailTemplate>>> {
	constructor() {
		const store = datasourcestore({
			dataSource: emailTemplateDS,
			queryParams: {
				limit: 20
			},
			sort: [{property: "name", isAscending: true}]
		});

		const columns = [
			column({
				id: "id",
				hidden: true,
			}),
			column({
				id: "name",
				header: t("Name"),
				sortable: true,
			}),
			column({
				id: "language",
				header: t("Langugage"),
				width: 90,
				sortable: true,
			}),
			menucolumn({
				id: "key",
				menu: menu({},
					btn({
						text: t("Edit"),
						icon: "edit",
						handler: (btn) => {
							const record = this.store.get(btn.parent!.dataSet.rowIndex)!;
							const dlg = new EmailTemplateDialog();
							dlg.load(record.id).then(() => dlg.show());
						}
					}),
					btn({
						text: t("Copy"),
						icon: "file_copy",
						handler: (btn) => {
							const record = this.store.get(btn.parent!.dataSet.rowIndex)!;
							const newRecord: any = structuredClone(record);
							delete newRecord.id;
							newRecord.attachments.map((b: any) => delete b.id);
							const dlg = new EmailTemplateDialog();
							dlg.form.value = newRecord;
							dlg.show();
						}
					}),
					btn({
						text: t("Delete"),
						icon: "delete",
						handler: (btn) => {
							const record = this.store.get(btn.parent!.dataSet.rowIndex)!;
							void emailTemplateDS.confirmDestroy([record.id]);
						}
					})
				)
			})
		];
		super(store, columns);
	}
}