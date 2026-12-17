import {User} from "./User.js";
import {Observable, ObservableEventMap, root, t} from "@intermesh/goui";
import {client} from "../jmap/index.js";
import {LoginWindow} from "./LoginWindow.js";
import {FormDraft} from "../components/FormDraft.js";

interface AuthManagerEventMap extends ObservableEventMap {
	login: {loginWindow: LoginWindow}
}

/**
 * Authentication manager
 */
class AuthManager extends Observable<AuthManagerEventMap> {

	private _requireLogin?: Promise<User>;

	constructor() {
		super();

		client.on("sessionexpired", () => {
			this.onSessionExpired();
		});
	}

	/**
	 * Reloads to show the login, like the legacy go.Router.login()
	 *
	 * When the server accepted the session after the previous reload but refuses the calls again, reloading would loop,
	 * so it doesn't reload again within a minute.
	 */
	private onSessionExpired() {
		const last = parseInt(sessionStorage.getItem("sessionExpiredAt") ?? "0");
		if(Date.now() - last < 60000) {
			console.error("The server refuses the session again right after reloading. Not reloading again.");
			return;
		}
		sessionStorage.setItem("sessionExpiredAt", Date.now().toString());

		alert(t("Your session is no longer valid. Press OK to authenticate."));
		document.location.reload();
	}

	/**
	 * Log out and reload to show the login
	 *
	 * The logout button, the legacy go.AuthenticationManager.logout() and the logout after inactivity use this.
	 *
	 * @param removeDrafts Remove the unsaved form changes of {@link FormDraft}. The logout after inactivity keeps them,
	 *   so work isn't lost when the user didn't log out on purpose.
	 */
	public async logout(removeDrafts = true) {
		root.mask();

		if(removeDrafts) {
			// Unsaved form changes of this user must not stay in the browser
			FormDraft.saving = false;
			FormDraft.removeAll();
		}
		try {
			await client.logout();
		} catch(e) {
			console.error(e);
		}

		// Drop the route of the last opened module, so the next login opens the default module
		window.history.replaceState(null, "", window.location.pathname + window.location.search);

		document.location.reload();
	}

	/**
	 * Will continue if user is authenticated and present login dialog if not
	 *
	 * @todo what if there are concurrent requests to this method?
	 */
	public async requireLogin(): Promise<User> {

		if(this._requireLogin) {
			return this._requireLogin;
		}

		this._requireLogin = new Promise(async (resolve) => {

			// The loading spinner shows until the web client has opened its first page and unmasks it
			root.mask(undefined, 0);

			await client.authenticate();

			while(!client.isLoggedIn()) {
				root.unmask();
				// The login window masks the page again when the user logged in
				await this.showLogin();
			}

			resolve(client.user);
		});

		return this._requireLogin;
	}
	private showLogin() {
		return new Promise<void>((resolve, reject) => {
			const loginWindow = new LoginWindow();

			this.fire("login", {loginWindow})
			loginWindow.show();

			loginWindow.on('login', () => {
				resolve();
			});

			loginWindow.on('cancel', () => {
				reject();
			})
		})

	}
}

export const authManager = new AuthManager();