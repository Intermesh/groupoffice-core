import {FormWindow} from "../../../components/index.js";
import {
	autocompletechips, browser, btn, checkbox, Component,
	checkboxselectcolumn,
	column,
	datasourcestore,
	fieldset, Notifier, p, passwordfield,
	t,
	table,
	TextField,
	textfield
} from "@intermesh/goui";
import {groupDS, userDS} from "../../../auth/index.js";
import {modules} from "../../../Modules.js";
import {UserSettingsWindow} from "../../settings/index.js";

/**
 * Adds to the dialog, like the mailbox options of the serverclient module
 *
 * @param dialog The dialog. Use its form events to act on save.
 * @param container The container with the fields, to add a fieldset to
 */
export type CreateUserDialogExtension = (dialog: CreateUserDialog, container: Component) => void;

/**
 * Functions that modules register in their init() to add to the dialog for creating users
 */
export const createUserDialogExtensions: CreateUserDialogExtension[] = [];

export class CreateUserDialog extends FormWindow {
	constructor() {
		super("User");

		this.modal = true;

		this.title = t("Create user");

		this.width = 460;
		this.height = 740;

		// Continue with the other settings of the new user
		this.form.on("save", async ({data, isNew}) => {
			if(!isNew) {
				return;
			}
			const user = await userDS.single(data.id);
			if(user) {
				new UserSettingsWindow(undefined, user).show();
			}
		});

		const settings = modules.get("core", "core")!.settings;
		this.generalTab.items.add(

			fieldset({},
				textfield({
					label: t("Name"),
					name: "displayName",
					required: true,
					listeners: {
						change: ({target, newValue}) => {
							const usernameFld = target.nextSibling() as TextField, emailField = usernameFld.nextSibling() as TextField;
							usernameFld.value = newValue.toLowerCase().replace(/\s+/g, ".");

							emailField.value = usernameFld.value + "@";
						}
					}
				}),

				textfield({
					label: t("Username"),
					name: "username",
					required: true,
					pattern: "[A-Za-z0-9_\\-.@]*"
				}),

				textfield({
					label: t("E-mail"),
					name: "email",
					required: true,
					listeners: {
						change: ({target, newValue}) => {
							const recoveryEmailFld = target.nextSibling() as TextField;
							if(recoveryEmailFld.value == "")
								recoveryEmailFld.value = newValue;
						}
					}
				}),

				textfield({
					label: t("Recovery e-mail"),
					name: "recoveryEmail",
					required: true,
					hint: t("This e-mail will be used to recover the password if the user forgets it.")
				}),
			),

			fieldset({},
				passwordfield({
					autocomplete: "new-password",
					ignorePasswordManagers: true,
					minLength: settings.passwordMinLength,
					required: true,

				})
					.on("generatepassword", ({target, password}) => {
						(target.nextSibling() as TextField).value = password;
					}),
				textfield({
					label: t("Confirm password"),
					required: true,
					type: "password",
					autocomplete: "new-password",
					ignorePasswordManagers: true,
					listeners: {
						validate: ({target}) => {
							const passwordFld = target.previousSibling() as TextField;

							if(target.value != passwordFld.value) {
								target.setInvalid(t("The passwords didn't match"));
							}
						}
					}
				}),
				checkbox({name: "forcePasswordChange", label: t("Force password change")}),
			),

			fieldset({},

				autocompletechips({
					list: table({
						headers: false,
						store: datasourcestore({
							dataSource: groupDS,
							filters: {
								default: {
									excludeEveryone: true,
									hideUsers: true
								}
							}
						}),
						rowSelectionConfig: {
							multiSelect: true
						},
						columns: [
							checkboxselectcolumn(),
							column({
								header: t("Name"),
								id: "name",
								sortable: true,
								resizable: true
							})
						]
					}),
					label: t("Groups"),
					name: "groups",

					chipRenderer: async (chip, value) => {
						chip.text = (await groupDS.single(value)).name;
					},
					pickerRecordToValue(field, record): any {
						return record.id;
					},
					listeners: {
						autocomplete: ({target, input}) => {
							target.list.store.setFilter("autocomplete", {text: input});
							void target.list.store.load();
						}
					},

					value: modules.get("core","core")!.settings.defaultGroups,
				})

				)
		);

		createUserDialogExtensions.forEach(fn => fn(this, this.generalTab));
	}
}
