import {FormWindow} from "../../components/index.js";
import {displayfield, fieldset, t, translate} from "@intermesh/goui";
import {moduleSystemSettings, ModuleInfo} from "./SystemSettingsModules.js";
import {ModulePermissionPanel} from "./ModulePermissionPanel.js";

export class ModuleDialog extends FormWindow {
	private readonly permissionPanel: ModulePermissionPanel;

	constructor(moduleInfo:ModuleInfo) {
		super("Module");

		this.title = moduleInfo.title;
		this.stateId = "module-dialog";
		this.modal = true;
		this.maximizable = true;

		this.width = 1000;
		this.height = 800;


		this.generalTab.items.add(
			fieldset({},
				displayfield({
					label: t("Author"),
					value: moduleInfo.author
				}),
				displayfield({
					label: t("Description"),
					value: moduleInfo.description
				})
			)
		);

		// with the translations of the module, see translate.withModule()
		this.generalTab.items.add(...translate.withModule(moduleInfo.package, moduleInfo.name,
			() => moduleSystemSettings.getPanels(moduleInfo.package, moduleInfo.name).map(c => new c)));

		const permissionPanel = this.permissionPanel = new ModulePermissionPanel(moduleInfo);
		permissionPanel.cls = "fit";
		this.cards.items.add(permissionPanel);

		permissionPanel.load();
	}

	/**
	 * Show the permissions, for example after the module was installed
	 */
	public showPermissions() {
		this.cards.activeItem = this.permissionPanel;
	}
}
