import {column, datasourcestore, Store, Table, t, btn, menu, menucolumn, DataSourceStore} from "@intermesh/goui";
import {PdfTemplate, pdfTemplateDS} from "./index";
import {JmapDataSource} from "../../jmap";
import {PdfTemplateDialog} from "./PdfTemplateDialog";

export class PdfTemplateTable extends Table<DataSourceStore<JmapDataSource<PdfTemplate>>> {

	constructor(module: {name: string, package: string}) {

		const store = datasourcestore({
			dataSource: pdfTemplateDS,
			queryParams: {
				limit: 20
			},
			filters: {
				module: {module: module}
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
							const dlg = new PdfTemplateDialog();
							dlg.load(record.id).then(() => dlg.show());
						}
					}),
					btn({
						text: t("Copy"),
						icon: "file_copy",
						handler: (btn) => {
							const record = this.store.get(btn.parent!.dataSet.rowIndex)!;
							debugger;
							const newRecord: any = structuredClone(record);
							delete newRecord.id;
							newRecord.blocks.map((b: any) => delete b.id);
							const dlg = new go.pdftemplate.TemplateDialog();
							dlg.setValues(newRecord);
							dlg.show();
						}
					}),
					btn({
						text: t("Delete"),
						icon: "delete",
						handler: (btn) => {
							const record = this.store.get(btn.parent!.dataSet.rowIndex)!;
							void pdfTemplateDS.confirmDestroy([record.id]);
						}
					})
				)
			})
		];
		super(store, columns);

		this.on('rowdblclick', async ({storeIndex}) => {
			const dlg = new PdfTemplateDialog();
			dlg.load(this.store.get(storeIndex)!.id).then(() => dlg.show());
		});
	}
}