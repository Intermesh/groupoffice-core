import {AbstractModuleSystemSettingsPanel} from "./AbstractModuleSystemSettingsPanel.js";
import {btn, checkbox, comp, Component, fieldset, htmlfield, select, t, textfield, Window} from "@intermesh/goui";
import {systemSettingsPanels} from "./SystemSettingsWindow.js";
import {AbstractSystemSettingsPanel} from "./AbstractSystemSettingsPanel.js";
import {LanguageField, languagefield} from "../../components/index.js";
import {client} from "../../jmap/index.js";
import {callback} from "chart.js/helpers";

class General extends AbstractModuleSystemSettingsPanel {

	private loginMessageField?: Component;
	private languageFld!: LanguageField;

	constructor() {
		super("general", t("General"), "core", "core", "description");

		this.reloadOnChange = ["title"];

		this.loginMessageField = htmlfield({
			name: "loginMessage",
			label: t("Login message"),
			hint: t("This message will show on the login screen"),
			disabled: true,
			height: 200
		});


		this.settingsForm.items.add(

			fieldset({width: 400},
				textfield({
					name: "title",
					label: t("Title"),
					hint: t("Used as page title and sender name for notifications")
				}),

				comp({cls: "hbox gap", style: {alignItems: "start"}},
					this.languageFld = languagefield({
						flex: 1,
						hint: t("The language is automatically detected from the browser. If the language is not available then this language will be used.")
					}),
					btn({
						icon: "download",
						title: t("Download spreadsheet to translate"),
						handler: async () => {
							this.mask();

							try {
								const response = await client.jmap("community/dev/Language/export",
									{
										language: this.languageFld.value
									});

								void client.downloadBlobId(response.blobId, "lang_" + this.languageFld.value + ".csv");
							} catch (e) {
								void Window.error(e);
							} finally {
								this.unmask();
							}

						}
					})
				),

				select({
					name: "pdfFont",
					label: t("PDF font"),
					value: "",
					options: [
						{value: "", name: t("Automatic")},
						{value: "dejavusans", name: "DejaVu Sans"},
						{value: "freesans", name: "FreeSans"},
						{value: "freeserif", name: "FreeSerif"},
						{value: "helvetica", name: "Helvetica"},
						{value: "times", name: "Times"},
						{value: "kozgopromedium", name: "Kozuka Gothic - " + t("Japanese")},
						{value: "kozminproregular", name: "Kozuka Mincho - " + t("Japanese")},
						{value: "stsongstdlight", name: "STSong - " + t("Chinese (Simplified)")},
						{value: "msungstdlight", name: "MSung - " + t("Chinese (Traditional)")},
						{value: "hysmyeongjostdmedium", name: "HYSMyeongJo - " + t("Korean")}
					],
					hint: t("Font of generated PDF files. Automatic uses a font with the characters of the system language, like Japanese or Chinese.")
				}),

				textfield({
					name: "URL",
					label: t("URL"),
					hint: t("The full URL to GroupOffice.")
				})
			),

			fieldset({},
				checkbox({
					name: "maintenanceMode",
					label: t("Enable maintenance mode"),
					hint: t("When maintenance mode is enabled only administrators can login")
				}),

				checkbox({
					name: "loginMessageEnabled",
					label: t("Enable login message"),
					listeners: {
						setvalue: ({newValue}) => {

							this.loginMessageField!.disabled = !newValue || this.isReadOnly("loginMessage");
						}
					}
				}),

				this.loginMessageField
			)
		)
	}



	// TODO: Implement language export functionality
	// private async onExportLanguage() {
	// 	this.mask(t("Exporting..."));
	// 	try {
	// 		const response = await client.jmap("community/dev/Language/export", {
	// 			language: this.languageCombo.value
	// 		});
	// 		if (response.blobId) {
	// 			downloadBlob(response.blobId);
	// 		}
	// 	} finally {
	// 		this.unmask();
	// 	}
	// }
}

systemSettingsPanels.add(General);
