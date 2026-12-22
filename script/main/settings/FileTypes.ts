import {AbstractSettingsPanel} from "./AbstractSettingsPanel.js";
import {
	btn,
	comp,
	containerfield,
	datasourceform,
	fieldset,
	MapField,
	mapfield,
	p,
	select,
	t,
	tbar,
	textfield
} from "@intermesh/goui";
import {userSettingsPanels} from "./UserSettingsWindow.js";
import {userDS} from "../../auth/index.js";
import {fileHandlers} from "../../files/BuiltInFileHandlers.js";

/**
 * The programs that open files by default, per file extension. A user also sets them with "Default program" in an
 * "Open with" menu.
 */
userSettingsPanels.add(class FileTypes extends AbstractSettingsPanel {
	private readonly defaults: MapField;

	constructor() {
		super("filetypes", t("File types"), "file_open");

		this.items.add(this.form = datasourceform({dataSource: userDS, cls: "autofit"},
			fieldset({legend: t("Open with")},
				p(t("Files open with the program you choose here. Other files open with the program that suits them best.")),

				this.defaults = mapfield({
					name: "fileHandlers",
					// the extension is the key in the map of the user
					keyFieldName: "extension",
					buildField: () => containerfield({cls: "hbox gap", keepUnknownValues: false},
						textfield({
							name: "extension",
							label: t("Extension"),
							required: true,
							width: 160,
							listeners: {
								change: ({target, newValue}) => {
									// "docx", not ".DOCX"
									target.value = String(newValue ?? "").trim().toLowerCase().replace(/^\.+/, "");
								}
							}
						}),
						select({
							name: "handlerId",
							label: t("Open with"),
							required: true,
							flex: 1,
							options: fileHandlers.all().map(h => ({value: h.id, name: h.name}))
						}),
						btn({
							icon: "delete",
							title: t("Delete"),
							handler: btn => {
								btn.parent!.remove();
							}
						})
					)
				}),

				tbar({},
					btn({
						icon: "add",
						text: t("Add"),
						handler: () => {
							this.defaults.add({extension: "", handlerId: "browser"});
						}
					})
				)
			)
		));
	}
});
