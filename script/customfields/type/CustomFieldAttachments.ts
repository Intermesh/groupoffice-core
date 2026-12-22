import {CustomFieldType} from "./CustomFieldType.js";
import {
	ArrayField,
	arrayfield,
	browser,
	btn,
	comp,
	containerfield,
	h4,
	t,
	textfield,
	Window
} from "@intermesh/goui";
import {CustomFieldDialog} from "../CustomFieldDialog.js";
import {CustomFieldAttachmentsDialog} from "./CustomFieldAttachmentsDialog.js";
import {CustomField, customFields} from "../CustomFields.js";
import {client} from "../../jmap/index.js";
import {MimeType} from "../../util/MimeType.js";
import {fileHandlers} from "../../files/BuiltInFileHandlers.js";

export class CustomFieldAttachments extends CustomFieldType {
	constructor() {
		super(
			"Attachments",
			"attachment",
			t("Attachments")
		)
	}

	getDialog(): CustomFieldDialog {
		return new CustomFieldAttachmentsDialog();
	}

	createDetailField(field: CustomField) {
		const config = this.getDetailFieldConfig(field);

		const list = arrayfield({
			name: config.name,
			// the heading shows the name
			label: undefined,
			cls: "",
			listeners: {
				setvalue: ({target, newValue}) => {
					// hide the heading too, and tell the field set so it can hide when it's empty
					target.hidden = wrap.hidden = !newValue || newValue.length == 0;
				}
			},
			buildField: (v: any) => containerfield({cls: "hbox"},
				this.createFileButton(v),
				this.createOpenWithButton(v)
			)
		});

		const wrap = comp({hidden: true},
			h4({cls: "customfield-attachments-label", text: config.label}),
			list
		);

		return wrap;
	}

	createFormField(field: CustomField) {
		const config = this.getFormFieldConfig(field);

		// The value is a list of {blobId, name, description}
		const list = arrayfield({
			...config,
			// the heading shows the name
			label: undefined,
			cls: "",
			buildField: (v: any) => containerfield({cls: "hbox"},
				textfield({hidden: true, name: "name"}),
				textfield({hidden: true, name: "blobId"}),
				textfield({hidden: true, name: "description"}),
				this.createFileButton(v),
				this.createOpenWithButton(v),
				btn({
					icon: "delete",
					title: t("Delete"),
					handler(btn) {
						btn.parent!.remove();
					}
				})
			)
		});

		return comp({},
			h4({cls: "customfield-attachments-label", text: config.label}),
			list,
			btn({
				icon: "attach_file",
				text: t("Attach file"),
				handler: () => this.attachFile(list)
			})
		)
	}

	/**
	 * The menu with the programs that open an attachment, and "Download"
	 */
	private createOpenWithButton(v: { blobId: string, name: string }) {
		return btn({
			icon: "more_vert",
			title: t("Open with"),
			menu: fileHandlers.openWithMenu({name: v.name, blobId: v.blobId})
		});
	}

	/**
	 * The button of an attachment, which opens it with the default program
	 */
	private createFileButton(v: { blobId: string, name: string, description?: string }) {
		return btn({
			cls: "customfield-attachment",
			icon: MimeType.icon(v.name ?? ""),
			text: v.description || v.name,
			flex: 1,
			handler() {
				void fileHandlers.openWith({name: v.name, blobId: v.blobId});
			}
		});
	}

	private attachFile(list: ArrayField) {
		browser.pickLocalFiles(true).then(files => {
			list.mask();
			client.uploadMultiple(files).then(blobs => {
				const attached = list.value.map(a => a.blobId);
				for (const r of blobs) {
					// the same file can't be attached twice
					if (!attached.includes(r.id)) {
						list.addValue({blobId: r.id, name: r.name, description: ""});
						attached.push(r.id);
					}
				}
			}).catch(e => {
				void Window.error(e);
			}).finally(() => {
				list.unmask();
			});
		});
	}
}

customFields.registerType(new CustomFieldAttachments);