import {btn, Component, searchbtn, tbar} from "@intermesh/goui";
import {EmailTemplateTable} from "./EmailTemplateTable";
import {EmailTemplateDialog, EmailTemplateDialogOptions} from "./EmailTemplateDialog";
import {modules} from "../../Modules";

/**
 * The e-mail templates of a module, to add, edit, copy and delete them
 */
export class EmailTemplatePanel extends Component {
	public readonly tbl: EmailTemplateTable;

	/**
	 * @param key Only the templates for this purpose of the module, like "debtor-action-1". Undefined for all
	 *   templates of the module.
	 * @param module The module that the templates are of
	 * @param dialogOptions The options of the dialog, see {@see EmailTemplateDialogOptions}
	 */
	constructor(key: string | undefined, module: { name: string, package: string }, dialogOptions: EmailTemplateDialogOptions = {}) {
		super();
		this.tbl = new EmailTemplateTable(dialogOptions);
		const m = modules.get(module.package, module.name);

		this.items.add(tbar({},
				"->",
				searchbtn({
					listeners: {
						input: ({text}) => {
							void this.tbl.store.setFilter("text", text ? {text} : undefined).load();
						}
					}
				}),
				btn({
					icon: "add",
					cls: "primary",
					handler: () => {
						const dlg = new EmailTemplateDialog(dialogOptions);
						dlg.form.value = {
							key: key ?? null,
							moduleId: m!.id,
							attachments: []
						};
						dlg.show();

					}
				})),
			this.tbl
		);
		this.tbl.store.setFilter("module", {module: {package: module.package, name: module.name}});
		if (key !== undefined) {
			this.tbl.store.setFilter('key', {key: key});
		}
		void this.tbl.store.load();
	}
}
