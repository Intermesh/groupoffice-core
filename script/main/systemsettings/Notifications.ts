import {AbstractModuleSystemSettingsPanel} from "./AbstractModuleSystemSettingsPanel.js";
import {
	btn,
	checkbox,
	Component,
	fieldset,
	numberfield,
	ObjectUtil,
	select,
	t,
	TextField,
	textfield,
	tbar,
	Window
} from "@intermesh/goui";
import {systemSettingsPanels} from "./SystemSettingsWindow.js";
import {client} from "../../jmap/index.js";
import {AbstractSystemSettingsPanel} from "./AbstractSystemSettingsPanel.js";

class Notifications extends AbstractModuleSystemSettingsPanel {

	private verifyCertField?: Component;
	private systemEmailField?: TextField;

	constructor() {
		super("notifications", t("Notifications"),  "core", "core","notifications");

		this.verifyCertField = checkbox({
			name: "smtpEncryptionVerifyCertificate",
			label: t("Verify SSL certificate"),
			value: true
		});

		this.systemEmailField = textfield({
			name: "systemEmail",
			type: "email",
			label: t("System e-mail"),
			required: true
		});

		this.settingsForm.items.add(
			fieldset({
					width: 400,
					legend: t("Outgoing E-mail (SMTP)")
				},

				this.systemEmailField,

				textfield({
					name: "smtpHost",
					label: t("Hostname"),
					value: "localhost",
					required: true
				}),

				numberfield({
					name: "smtpPort",
					label: t("Port"),
					value: 587,
					decimals: 0
				}),

				textfield({
					name: "smtpUsername",
					label: t("Username")
				}),

				textfield({
					name: "smtpPassword",
					label: t("Password"),
					type: "password"
				}),

				select({
					name: "smtpEncryption",
					label: t("Encryption"),
					value: "tls",
					options: [
						{value: "tls", name: "TLS"},
						{value: "ssl", name: "SSL"},
						{value: null, name: t("None")}
					],
					listeners: {
						change: ({newValue}) => {
							if (this.verifyCertField) {
								this.verifyCertField.disabled = (newValue == null) || this.isReadOnly("smtpEncryptionVerifyCertificate");
							}
						}
					}
				}),

				this.verifyCertField,

				numberfield({
					name: "smtpTimeout",
					label: t("Timeout (s)"),
					value: 30,
					decimals: 0
				}),

				tbar({},
					btn({
						text: t("Send test message"),
						handler: () => this.sendTestMessage()
					})
				)
			)
		)
	}

	async load(): Promise<any> {
		await super.load();
		// Note: The verify cert field disabled state is handled by the change listener on the encryption field
	}

	private async sendTestMessage() {
		this.mask();
		try {

			// Only send the changed settings. The server uses the saved values for the others. The SMTP password is never
			// sent to the client, so sending the empty field would clear it.
			const changed = ObjectUtil.diff(this.settingsForm.getOldValue(), this.settingsForm.value);
			const response = await client.jmap("core/Settings/sendTestMessage", changed);

			if (!response.success) {
				throw response;
			}

			void Window.alert(t("A message was sent successfully to {email}").replace('{email}', this.systemEmailField?.value || ""));
		} catch (error: any) {
			const errorMsg = error.message ? "\n\n" + error.message : "";
			void Window.alert(t("Failed to send message to {email}").replace('{email}', this.systemEmailField?.value || "") + errorMsg);
		} finally {
			this.unmask();
		}
	}
}

systemSettingsPanels.add(Notifications);
