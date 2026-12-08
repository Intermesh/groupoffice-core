import {
	btn,
	Button,
	CardContainer,
	cards,
	checkbox,
	comp,
	Component,
	Fieldset,
	fieldset,
	form,
	Form,
	menu,
	Notifier,
	t,
	tbar,
	textfield,
	Toolbar,
	Window,
	WindowEventMap
} from "@intermesh/goui";
import {RegisterForm} from "./RegisterForm.js";
import {client, ForgottenData} from "../jmap/index.js";

export interface LoginEventMap extends WindowEventMap {
	cancel: {}
	login: {}
}

export class LoginWindow extends Window<LoginEventMap> {

	private loginForm!: Form;

	private loginCard!: Component;

	private otpForm!: Form;

	private loginToken = "";

	/**
	 * The "Remember my login" choice of the first step. The server creates the remember me login on the request that
	 * completes the login, which is the second factor step when the user has one.
	 */
	private rememberLogin = false;

	private cardContainer!: CardContainer;
	private registerForm!: Form;
	private forgotPasswordForm!: Form;

	private signinButtonFieldSet: Fieldset;

	public addSignInButton(btn: Button) {
		this.signinButtonFieldSet.hidden = false;
		this.signinButtonFieldSet.items.add(btn);

		this.center();
	}

	protected createModalOverlayCls() {
		return "goui-window-modal-overlay login-overlay";
	}

	protected createHeader(): Toolbar {
		const header = super.createHeader();

		header.items.insert(this.closable ? -1 : header.items.count(),
			btn({
				icon: "language",
				menu: menu({
						listeners: {
							show: async ({target}) => {
								const c = await client.getCapabilities();

								target.items.add(...Object.entries(c.languages).map(([iso, text]) =>
									btn({
										handler: () => {
											document.location = BaseHref + "?lang=" + iso;
										},
										text
									})
								));
							}
						}
					},

				)
			})
		)

		return header;
	}

	constructor() {
		super();

		this.width = 480;
		this.height = "auto";
		this.title = t("Login required");
		this.cls = "login";
		this.modal = true;
		this.resizable = false;
		this.draggable = false;
		this.draggable = false;
		this.closable = false;


		this.on("show", async () => {
			const c = await client.getCapabilities();

			if(c.settings.allowRegistration) {
				this.findChild("register")!.hidden = false;
			}

			if(c.settings.loginMessageEnabled) {
				// Notifier.error(c.settings.loginMessage)

				this.loginCard.items.insert(0,
					fieldset({},comp({
						cls: "card pad",
						html: c.settings.loginMessage
					}))
				);

				this.center();
			}
		})

		this.on("close", async window => {
			if (!await client.isLoggedIn()) {
				// closed without successful login
				await Window.alert(t("Login is required for this page. You will return to the previous page."), t("Login required"));

				history.back();
			}
		})

		this.loginForm = form({
				handler: (form: Form) => {
					this.login(form);
				}
			},

			this.signinButtonFieldSet = fieldset({hidden: true, cls: "flow border-bottom"}),

			fieldset({
					cls:  "flow"
				},

				textfield({
					label: t("Username"),
					name: "username",
					autocomplete: "username",
					required: true
				}),
				textfield({
					label: t("Password"),
					type: "password",
					name: "password",
					autocomplete: "current-password",
					required: true
				}),

				checkbox({
					type: "switch",
					label: t("Remember my login on this device"),
					name: "rememberLogin"
				}),

				btn({
					style: {
						width: "100%"
					},
					type: "submit",
					text: t("Login")
				})
			)
		);

		// The register button must stay outside the login form. iOS Safari takes a form with a "Register" button for a
		// sign-up form. It then offers to generate a new password instead of the saved login, also for password managers.
		this.loginCard = comp({
				cls: "fit scroll"
			},

			this.loginForm,

			fieldset({
					cls: "flow login-actions"
				},

				btn({
					itemId: "register",
					style: {
						width: "100%"
					},
					cls: "filled",
					type: "button",
					hidden: true,
					text: t("Register"),
					handler: () => {
						this.showRegisterForm();
					}
				}),

				comp({style: {display: "flex", justifyContent: "center"}},
					btn({
						cls: "small",
						text: t("Forgot password?"),
						type: "button",
						handler: () => {
							void this.showForgotPassword();
						}
					})
				),
			)
		);

		this.otpForm = form({
				flex: 1,
				hidden: true,
				handler: async (form: Form) => {
					let loggedIn = false;
					try {
						this.mask();
						const response = await client.auth({
							loginToken: this.loginToken,
							rememberLogin: this.rememberLogin,
							authenticators: {
								otpauthenticator: <{ code: string }>form.value
							}
						});

						switch (response.status) {
							case 201:
								loggedIn = await this.onLoginSuccess(response);
								break;

							default:
								Notifier.error(response.statusText);
						}
					} catch (e) {
						Notifier.error(t("Sorry, an unexpected error occurred") + ": " + e);
					} finally {
						if(!loggedIn) {
							this.unmask();
						}
					}
				}
			},
			fieldset({
					flex: "1",
					cls:  "flow scroll"
				},
				comp({
					tagName: "p",
					html: t("Please provide the one time code from your device")
				}),

				textfield({
					label: t("Code"),
					name: "otp_code",
					required: true,
					autocomplete: "one-time-code"
				}).on('render', ({target}) => {
					target.el.inputMode = 'numeric';
					target.el.attr('maxlength', '6');
					target.el.attr('pattern', '[0-9]*');
					target.el.on('paste', e => {
						e.preventDefault();
						const text = e.clipboardData?.getData('text') || '';
						target.value = text.replace(/\D/g, '').slice(0, 6);
					})
				})
			),

			tbar({},
				btn({
					type: "button",
					text: t("Cancel"),
					handler: () => {
						this.close();
						this.fire("cancel", {});
					}
				}),
				comp({
					flex: 1
				}),

				btn({
					type: "submit",
					text: t("Login")
				})
			)
		);

		this.cardContainer = cards({flex: 1}, this.loginCard, this.otpForm);

		// Only shown when the window is maximized, on mobile devices. See the login-logo class in style/_main.scss.
		this.items.add(comp({cls: "login-logo"}), this.cardContainer);
	}

	private async showForgotPassword() {

		const c = await client.getCapabilities();
		if(c.settings.lostPasswordURL){
			document.location.replace(c.settings.lostPasswordURL);
			return;
		}

		if (!this.forgotPasswordForm) {
			this.forgotPasswordForm = form(
				{
					cls: "vbox fit",
					handler: async (form) => {
						this.loginCard.show();

						try {
							const response = await client.auth(Object.assign({action: "forgotten"}, form.value ) as ForgottenData);
							if(!response.ok) {
								throw new Error(response.status + " " + response.statusText);
							}
							Notifier.success(t("If an account was found, you should receive an e-mail with instructions shortly."));
						} catch(e) {
							// For example when the mail couldn't be sent. Before, this said the mail was sent.
							console.error(e);
							Notifier.error(t("Sorry, an error occurred"));
						}

					}
				},
					fieldset({flex: 1} ,

						comp({
							tagName: "p",
							text: t("Please enter your e-mail address to receive an e-mail to reset your password.")
						}),

						textfield({
							name: "email",
							type: "email",
							label: t("E-mail"),
							required: true
						}),

					),

				tbar({},
					btn({
						type: "button",
						text: t("Cancel"),
						handler: () => {
							this.forgotPasswordForm.reset();
							this.loginCard.show();
						}
					}),
					comp({
						flex: 1
					}),

					btn({
						type: "submit",
						text: t("Send")
					})
				)
				);


			this.cardContainer.items.add(this.forgotPasswordForm);
		}

		this.forgotPasswordForm.show();
		this.forgotPasswordForm.focus();
	}

	private showRegisterForm() {

		if (!this.registerForm) {
			this.registerForm = new RegisterForm();
			this.registerForm.on("submit", ({target}) => {
				if(target.isValid()) {
					this.close();
					Notifier.success(t("Registration successful"));
					this.fire("login", {});
				}
			});

			this.registerForm.on("cancel", (form) => {
				this.registerForm.reset();
				this.loginCard.show();
			});
			this.cardContainer.items.add(this.registerForm);
		}

		this.registerForm.show();
		this.registerForm.findField("displayName")!.focus();
	}

	focus(o?: FocusOptions) {
		this.loginForm.focus(o);
	}

	async login(form: Form) {

		// Stays masked after a successful login, until the window is hidden or the page reloads
		let loggedIn = false;
		try {
			this.mask();
			const response = await client.auth(form.value);

			switch (response.status) {
				case 200:
					response.json().then((responseData: any) => {

						this.loginToken = responseData.loginToken;
						this.rememberLogin = !!form.value.rememberLogin;
						//this.loginForm.hide();
						this.otpForm.show();
						this.otpForm.focus();
						this.center();
					});
					break;

				case 201:
					loggedIn = await this.onLoginSuccess(response);
					break;

				default:
					this.loginForm.findField("username")!.setInvalid(response.statusText);

					Notifier.error(response.statusText);
			}
		} catch (e) {
			Notifier.error(t("Sorry, an unexpected error occurred") + ": " + e);
		} finally {
			if(!loggedIn) {
				this.unmask();
			}
		}
	}

	/**
	 * Authenticates the client with the session of the login response
	 *
	 * @return true when the user is logged in and the window is hidden or the page reloads
	 */
	private async onLoginSuccess(response: any): Promise<boolean> {
		client.session = await response.json();
		const success = await client.authenticate();
		if(!success) {
			Notifier.error(t("Sorry, an unexpected error occurred"));
			return false;
		} else {
			// The page has the translations of the login screen. Reload for the user's own language, like the theme.
			if(client.user.language && client.user.language != GO.lang.iso) {
				const url = new URL(document.location.href);
				url.searchParams.delete("lang");
				document.location.replace(url.toString());
				return true;
			}
			//Notifier.success(t("Welcome back, {name}!").replace('{name}', client.user.displayName));
			this.hide();
			this.unmask();
			this.fire("login", {});
			return true;
		}

	}
}
