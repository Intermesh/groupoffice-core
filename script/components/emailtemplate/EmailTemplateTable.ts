import {btn, column, DataSourceStore, datasourcestore, menu, menucolumn, t, Table} from "@intermesh/goui";
import {EmailTemplate, emailTemplateDS} from "./index";
import {JmapDataSource} from "../../jmap";
import {EmailTemplateDialog, EmailTemplateDialogOptions} from "./EmailTemplateDialog";
import {AclLevel} from "../../auth";

/**
 * The permission level of the user on a template. A template without permissions of its own has that of the module.
 */
export function emailTemplatePermissionLevel(template: EmailTemplate): number {
	return template.permissionLevel ?? AclLevel.MANAGE;
}

export class EmailTemplateTable extends Table<DataSourceStore<JmapDataSource<EmailTemplate>>> {
	/**
	 * @param dialogOptions The options of the dialog that edits and copies a template
	 */
	constructor(private readonly dialogOptions: EmailTemplateDialogOptions = {}) {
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
				header: t("Language"),
				width: 90,
				sortable: true,
				hidden: dialogOptions.language === false
			}),
			menucolumn({
				id: "key",
				menu: menu({
						listeners: {
							show: ({target}) => {
								const level = emailTemplatePermissionLevel(this.store.get(target.dataSet.rowIndex)!);
								target.findChild("edit")!.disabled = level < AclLevel.WRITE;
								// an item with permissions of its own is deleted with manage permission
								target.findChild("delete")!.disabled = level < AclLevel.MANAGE;
							}
						}
					},
					btn({
						itemId: "edit",
						text: t("Edit"),
						icon: "edit",
						handler: (btn) => {
							this.edit(this.store.get(btn.parent!.dataSet.rowIndex)!);
						}
					}),
					btn({
						text: t("Copy"),
						icon: "file_copy",
						handler: (btn) => {
							const record = this.store.get(btn.parent!.dataSet.rowIndex)!;
							const newRecord: any = structuredClone(record);
							// the copy is new, with permissions of its own
							for (const property of ["id", "acl", "aclId", "permissionLevel"]) {
								delete newRecord[property];
							}
							newRecord.attachments?.forEach((b: any) => delete b.id);
							const dlg = new EmailTemplateDialog(this.dialogOptions);
							dlg.form.value = newRecord;
							dlg.show();
						}
					}),
					btn({
						itemId: "delete",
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

		this.on("rowdblclick", ({storeIndex}) => {
			this.edit(this.store.get(storeIndex)!);
		});
	}

	/**
	 * Edit a template, when the user may
	 */
	public edit(record: EmailTemplate) {
		if (emailTemplatePermissionLevel(record) < AclLevel.WRITE) {
			return;
		}
		const dlg = new EmailTemplateDialog(this.dialogOptions);
		dlg.load(record.id).then(() => dlg.show());
	}
}
