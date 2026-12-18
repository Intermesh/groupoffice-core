import {FormWindow} from "../FormWindow";
import {fieldset, htmlfield, Notifier, t, textfield} from "@intermesh/goui";
import {languagefield} from "../form";
import {attachmentsfield} from "../form/AttachmentsField";
import {client} from "../../jmap";

/**
 * Options of the e-mail template dialog, which differ per module
 */
export interface EmailTemplateDialogOptions {
	/** Show the language of the template. On by default. */
	language?: boolean,
	/** The subject must be filled in. On by default. */
	subjectRequired?: boolean,
	/** Show the permissions of the template, for a module whose templates have them (emailTemplatesHaveAcl() on the server) */
	permissions?: boolean,
	/** A hint below the text, like the tags that the module fills */
	bodyHint?: string
}

/**
 * Creates and edits an e-mail template
 *
 * Images in the text are uploaded as blobs: the server saves them as inline attachments of the template.
 */
export class EmailTemplateDialog extends FormWindow {

	constructor(options: EmailTemplateDialogOptions = {}) {
		super("EmailTemplate");
		this.title = t("Email template");
		this.width = 1000;
		this.height = 800;
		this.maximizable = true;
		this.resizable = true;
		this.collapsible = false;
		this.closable = true;

		const language = options.language ?? true;

		this.generalTab.items.add(
			fieldset({},
				textfield({
					name: "name",
					required: true,
					label: t("Name"),
				}),
				languagefield({hidden: !language, disabled: !language, required: language}),
				textfield({
					name: "subject",
					required: options.subjectRequired ?? true,
					label: t("Subject"),
				}),
				htmlfield({
					name: "body",
					label: t("Body"),
					hint: options.bodyHint,
					required: true,
					listeners: {
						insertimage: ({file, img}) => void this.uploadImage(file, img)
					}
				}),
				textfield({
					hidden: true,
					readOnly: true,
					name: "key"
				}),
				textfield({
					hidden: true,
					name: "moduleId",
					readOnly: true
				})
			),
			fieldset({},
				attachmentsfield()
			)
		);

		if (options.permissions) {
			this.addSharePanel();
		}

		this.form.on("load", ({data}) => this.title = data.name);
	}

	private async uploadImage(file: File, img: HTMLImageElement) {
		this.mask();
		try {
			const blob = await client.upload(file);
			// a URL that stays, in which the server finds the blob
			img.src = client.downloadUrl(blob.id);
			img.removeAttribute("id");
		} catch (e: any) {
			img.remove();
			Notifier.error(e.message ?? e);
		} finally {
			this.unmask();
		}
	}
}
