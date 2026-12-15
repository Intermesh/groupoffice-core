import {AbstractModuleSystemSettingsPanel} from "./AbstractModuleSystemSettingsPanel.js";
import {colorfield, comp, Component, fieldset, t} from "@intermesh/goui";
import {systemSettingsPanels} from "./SystemSettingsWindow.js";
import {imagefield} from "../../components/index.js";

class Appearance extends AbstractModuleSystemSettingsPanel {

	constructor() {
		super("appearance", t("Appearance"),"core", "core", "palette");
		this.cls = "hbox fit scroll";

		this.reloadOnChange = ["logoId", "logoIdDark", "primaryColor", "secondaryColor", "tertiaryColor", "accentColor",
			"primaryDark", "secondaryDark", "tertiaryDark", "accentDark"];

		this.settingsForm.items.add(
			// Light theme fieldset
			fieldset({flex: 1},
				comp({
					tagName: "label",
					text: t("Light")
				}),

				imagefield({
					name: "logoId",
					width: 200,
					icon: "image"
				}),

				this.createColorField("primaryColor", "Primary color", "--fg-main", "1652A1", t("Header bar, Input focus, Active elements, Links")),
				this.createColorField("secondaryColor", "Secondary color", "--c-primary", "00B0AD", t("Primary actions, Save buttons")),
				this.createColorField("tertiaryColor", "Tertiary color", "--c-secondary", "F3DB00", t("Active tab indication")),
				this.createColorField("accentColor", "Accent color", "--c-accent", "FF7200", t("Badges, warnings"))
			),

			// Dark theme fieldset
			fieldset({flex: 1},
				comp({
					tagName: "label",
					text: t("Dark")
				}),

				imagefield({
					name: "logoIdDark",
					width: 200,
					icon: "image"
				}),

				this.createColorField("primaryDark", "Primary color", "--fg-main", "1652A1", t("Header bar, Input focus, Active elements, Links")),
				this.createColorField("secondaryDark", "Secondary color", "--c-primary", "00B0AD", t("Primary actions, Save buttons")),
				this.createColorField("tertiaryDark", "Tertiary color", "--c-secondary", "F3DB00", t("Active tab indication")),
				this.createColorField("accentDark", "Accent color", "--c-accent", "FF7200", t("Badges, warnings"))
			)

		)
	}

	private createColorField(name: string, label: string, property: string, defaultColor: string, hint: string): Component {
		return colorfield({
			name: name,
			label: t(label),
			hint: hint,
			listeners: {
				change: ({newValue}) => {
					document.body.style.setProperty(property, '#' + (newValue || defaultColor));
				}
			}
		});
	}
}

systemSettingsPanels.add(Appearance);
