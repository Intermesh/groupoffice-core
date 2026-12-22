/**
 * @license https://github.com/Intermesh/goui/blob/main/LICENSE MIT License
 * @copyright Copyright 2023 Intermesh BV
 * @author Merijn Schering <mschering@intermesh.nl>
 */

import {
	browserStoreConnection,
	DateTime,
	EntityID,
	Format,
	FunctionUtil, INotification,
	Notifier,
	Observable,
	ObservableEventMap, p, State, t,
	Timezone
} from "@intermesh/goui";

import {fetchEventSource} from "@fortaine/fetch-event-source";
import {jmapds} from "./JmapDataSource.js";
import {User, userDS} from "../auth/index.js";
import {entities as e} from "../Entities.js";
import {LanguageField} from "../components/index.js";
import {modules} from "../Modules.js";
import {customFields} from "../customfields/index.js";
import {applyTheme} from "../util/Theme.js";


export interface LoginData {
	action?: "login"
	username?: string
	password?: string
	loginToken?: string
	/**
	 * Create a remember me login. Send it with the request that completes the login, also the second factor step.
	 */
	rememberLogin?: boolean
	authenticators?: {
		otpauthenticator?: {
			code: string
		} | undefined,
		/**
		 * The new password when the user must change it. currentPassword is the password of the first login step.
		 */
		forcepasswordchange?: {
			password: string,
			currentPassword: string
		} | undefined
	}
}


export interface RegisterData {
	action: "register",
	user: Partial<User>
}

export interface ForgottenData {
	action: "forgotten",
	email: String
}

/**
 * Check the hash of a password recovery link, or set a new password with it
 */
export interface RecoverData {
	action: "recover",
	hash: string,
	newPassword?: string
}

interface ClientEventMap  extends ObservableEventMap {
	authenticated: {session: any}
	logout: {}
	/**
	 * The server no longer accepts the session of the logged-in user, for example because it expired or the user logged
	 * out in another tab. Fires once.
	 */
	sessionexpired: {}
}



export type UploadResponse = {
	id: string,
	size: number,
	type: string,
	name: string,
	file: File,
	subfolder: string | undefined
}

export type JmapSession = {
	version: string
	// changes when the server cache is rebuilt, for example after an upgrade or module installation
	cacheClearedAt: number
	// $config['debug'] is on
	debug?: boolean
	auth: any
	accounts: any[]
	capabilities: any
	apiUrl: string
	downloadUrl: string
	pageUrl: string
	uploadUrl: string
	eventSourceUrl: string
	userId: EntityID
	state: any,
	accessToken: string,
	CSRFToken:string
}

/**
 * Result reference
 *
 * @link https://jmap.io/spec-core.html#references-to-previous-method-results
 */
export interface ResultReference  {
	/**
	 * The method call id (see Section 3.1.1) of a previous method call in the current request.
	 */
	resultOf: string,
	/**
	 * The required name of a response to that method call.
	 */
	name: string,
	/**
	 * A pointer into the arguments of the response selected via the name and resultOf properties. This is a JSON
	 * Pointer [@!RFC6901], except it also allows the use of * to map through an array (see the description below).
	 *
	 */
	path: string
}

export interface Capabilities {
	title:string
	modules: {name: string, package: string, entry: string, loginData?: any}[]
	languages: Record<string, string>
	settings: any
}

export interface UploadOptions {
	/**
	 * Show no notifications, for an upload of many files that shows its own progress
	 */
	silent?: boolean,
	/**
	 * Called with the number of bytes of the file that are uploaded
	 */
	onProgress?: (loaded: number) => void,
	/**
	 * Aborts the upload, which rejects with an "AbortError"
	 */
	signal?: AbortSignal
}

export class Client extends Observable<ClientEventMap> {
	private _lastCallCounter = 0;

	private _lastCallId?:string;
	private _requests: [method: string, params: any, callid: string][] = [];
	private _requestData: any = {};
	private _session?: JmapSession;

	private debugParam = "";// "XDEBUG_SESSION=1"

	private _user: User | undefined;

	/**
	 * Full URI to API without jmap.php
	 */
	public uri = "";

	public CSRFToken = "";

	/**
	 * Either a cookie + CSRFToken are used when the API is on the same site. If it's not then an access token can be used
	 *
	 * @private
	 */
	public accessToken = "";
	private delayedJmap: (...args: any[]) => void;
	private SSEABortController?: AbortController;
	private pollInterval?: any;
	private SSEEventsRegistered: boolean = false;
	private SSELastEntities?: string[];


	/**
	 * The network request timeout in milliseconds
	 *
	 * @private
	 */
	public requestTimeout = 30000;

	constructor() {
		super();


		this.delayedJmap = FunctionUtil.buffer(0, () => {
			this.doJmap();
		})
	}

	private capabilities?: Capabilities;

	/**
	 * Get the public modules and settings
	 */
	public async getCapabilities() {
		if(!this.capabilities) {
			const r = await fetch(BaseHref + "views/goui/capabilities.php")
			this.capabilities = await r.json();
		}

		return this.capabilities!;

	}

	set session(session: JmapSession) {

		if(session.accessToken) {
			this.accessToken = session.accessToken;
			sessionStorage.setItem("accessToken", this.accessToken);
		}

		this._session = session;

		if(session.CSRFToken) {
			this.CSRFToken = session.CSRFToken;
		}

		// this.fire("authenticated", this, session);
	}

	/**
	 * The session object.
	 *
	 * this.authenticate() has to be called first.
	 */
	get session(): JmapSession | undefined {
		return this._session;
	}

	/**
	 * Fetch the authentication domains of the session again. They change when a module like the IMAP or LDAP
	 * authenticator saves a server.
	 */
	public async reloadAuthDomains(): Promise<string[]> {
		const session = await this.request().then(response => response.json());
		if(this._session && session?.auth) {
			this._session.auth.domains = session.auth.domains ?? [];
		}
		return this._session?.auth?.domains ?? [];
	}

	/**
	 * Get the current user.
	 *
	 * this.authenticate() has to be called first.
	 */
	get user() : User {
		if (!this._user) {
			throw new Error("Not authenticated");
		}
		return this._user;
	}

	/**
	 * Validates the current session.
	 *
	 * this.session can be preset by a login dialog or other logic like in Group-Office.
	 * If it's not set it will call the JMAP API to retrieve the session using the accessToken.
	 */
	public async authenticate() {

		if(this._user) {
			return true;
		}

		if(!this.accessToken) {
			this.accessToken = sessionStorage.getItem("accessToken") || "";
		}

		if(!this._session) {
			this._session = await this.request().then(response => response.json())
				.catch(e => {
					console.log(e);
				})

			if(this._session && this._session.CSRFToken) {
				this.CSRFToken = this._session.CSRFToken;
			}
		}

		if(!this._session) {
			return false;
		}

		// Store component state per user, so the next user of a shared browser doesn't get it
		State.prefix = String(this._session.userId);

		// make sure we update user
		await userDS.reset();

		await Promise.all([
			userDS.single(this._session.userId).then(user => {
				this.setUser(user);
			})
			])

		// Before modules.init(), which starts the old framework
		applyTheme(this.user);

		userDS.on("change", async ( {target, changes}) => {
			if(this._user && changes.updated && changes.updated.indexOf(this._user.id) > -1) {
				const user =  await target.single(this._user.id);
				if(user) {
					this.setUser(user);
				}
			}
		})

		// Load custom fields and server modules
		await Promise.all([
			customFields.init(),
			modules.init()
		])

		this.fire("authenticated", {session: this._session});

		return true;
	}

	private setUser(user:User) {

		this._user = user;

		Format.dateFormat = this._user.dateFormat;
		Format.timeFormat = this._user.timeFormat;
		Format.timezone = this._user.timezone.toLowerCase() as Timezone;
		DateTime.defaultTimezone = Format.timezone;
		Format.currency = this._user.currency;
		Format.thousandsSeparator = this._user.thousandsSeparator;
		Format.decimalSeparator = this._user.decimalSeparator;
	}

	/**
	 * The ID of the last JMAP method call
	 */
	get lastCallId() {
		return this._lastCallId;
	}

	public isLoggedIn(): boolean {
		return !!this._user;
	}

	private nextRequestTimeout:number|undefined;

	/**
	 * Raises the timeout for the next HTTP request. A HTTP requests contains multiple JMAP calls.
	 *
	 * @param nextTimeout
	 */
	public raiseNextRequestTimeout(nextTimeout:number) {
		this.nextRequestTimeout = nextTimeout;
	}

	private requestsInProgress = 0;

	public isBusy() {
		return this.requestsInProgress > 0 || this._requests.length > 0;
	}

	private loggingOut = false;
	private sessionExpiredFired = false;

	/**
	 * Fires "sessionexpired" when the server refuses the session of the logged-in user
	 *
	 * Not before the user is logged in, because then the server refuses the session as expected, and not while logging
	 * out. Fires once.
	 */
	public sessionExpired() {
		if(!this._user || this.loggingOut || this.sessionExpiredFired) {
			return;
		}
		this.sessionExpiredFired = true;
		this.stopSSE();
		this.fire("sessionexpired", {});
	}

	private async request(data?: Object, tries = 1) : Promise<Response> {

		this.requestsInProgress++;
		try {
			const response = await fetch(this.uri + "jmap.php" + (this.debugParam ? '?' + this.debugParam : ''), {
				signal: AbortSignal.timeout(this.nextRequestTimeout ?? this.requestTimeout),
				method: data ? "POST" : "GET",
				mode: "cors",
				credentials: "include", // for cookie auth
				headers: this.buildHeaders(),
				body: data ? JSON.stringify(data) : undefined
			});

			this.nextRequestTimeout = undefined;

			if (response.status === 401) {
				this.sessionExpired();
			}

			if (!response.ok) {
				// network request fails. Try 3 times with 100ms delay
				if ((response.status === 0 && tries < 4)) {
					console.log("Retrying request " + tries);
					return FunctionUtil.delay(100, () => this.request(data, tries + 1))();
				}
				throw new Error(`Response status: ${response.status}: ${response.statusText}`);
			}

			return response;
		} finally {
			this.requestsInProgress--;
		}
	}

	/**
	 * Log out
	 *
	 * Waits for running requests, also those of the legacy code, deletes the data cached in the browser (IndexedDB) and
	 * ends the session on the server. Reload the page afterwards to show the login, or use authManager.logout() which
	 * does that.
	 */
	public async logout() {
		this.loggingOut = true;
		this.stopSSE();

		await this.waitForRequests();

		try {
			browserStoreConnection.disconnect();
			// Another tab could block the deletion
			await Promise.race([
				browserStoreConnection.deleteDatabase(),
				new Promise(resolve => setTimeout(resolve, 3000))
			]);
		} catch(e) {
			console.error("Failed to delete the browser database", e);
		}

		try {
			await fetch(this.uri + "auth.php" + (this.debugParam ? '?' + this.debugParam : ''), {
				signal: AbortSignal.timeout(this.requestTimeout),
				method: "DELETE",
				mode: "cors",
				credentials: "include",
				headers: this.buildHeaders()
			});
		} finally {
			this.CSRFToken = "";
			this.accessToken = "";
			sessionStorage.removeItem("accessToken");
			this.fire("logout", {});
		}
	}

	/**
	 * Wait until the JMAP requests and the legacy Ext.Ajax requests are done, but not longer than maxWait milliseconds
	 */
	private async waitForRequests(maxWait = 10000) {
		const until = Date.now() + maxWait;
		while(Date.now() < until && (this.isBusy() || window.Ext?.Ajax?.isLoading())) {
			await new Promise(resolve => setTimeout(resolve, 300));
		}
	}

	private static blobCache: Record<string, Promise<any>> = {};



	/**
	 * Generate a data URL for a blob ID
	 *
	 * @param blobId
	 */
	public async getBlobDataURL(blobId: string): Promise<string> {

		const r = await fetch(client.downloadUrl(blobId), {
			method: 'GET',
			credentials: "include",
			headers: this.buildHeaders()
		});

		const type = r.headers.get("Content-Type") || "application/octet-stream";
		const ab = await r.arrayBuffer();
		const b64 = btoa(
			new Uint8Array(ab).reduce((s, b) => s + String.fromCharCode(b), '')
		);
		return `data:${type};base64,${b64}`;
	}

	/**
	 * Generate an object URL for a blob ID
	 *
	 * @param blobId
	 */
	public getBlobURL(blobId: string) : Promise<string> {

		if (!Client.blobCache[blobId]) {
			let type: undefined | string;
			Client.blobCache[blobId] = fetch(client.downloadUrl(blobId), {
				method: 'GET',
				credentials: "include",
				headers: this.buildHeaders()
			})
				.then(r => {

					type = r.headers.get("Content-Type") || undefined

					return r.arrayBuffer()

				})
				.then(ab => URL.createObjectURL(new Blob([ab], {type: type})));
		}

		return Client.blobCache[blobId];
	}


	/**
	 * Releases an existing object URL which was previously created by calling getBlobURL()
	 *
	 * @param blobId
	 */
	public async revokeBlobURL(blobId:string) {
		if(blobId in Client.blobCache) {
			URL.revokeObjectURL(await Client.blobCache[blobId]);
			delete Client.blobCache[blobId];
		}
	}

	/**
	 * Downloads a blob ID
	 *
	 * @param blobId
	 * @param filename
	 */
	public async downloadBlobId(blobId: string, filename: string) {
		// Create a URL for the blob
		const url = await this.getBlobURL(blobId)
		// Create an anchor element to "point" to it
		const anchor = document.createElement('a');
		anchor.href = url;

		anchor.download = filename;

		// Simulate a click on our anchor element
		anchor.click();

		console.log("Downloading: " + url);

		// Discard the object data
		// URL.revokeObjectURL(url);
		void this.revokeBlobURL(url);
	}


	public auth(data: LoginData | RegisterData | ForgottenData | RecoverData) {

		return fetch(this.uri + "auth.php" + (this.debugParam ? '?'+this.debugParam : ''), {
			signal: AbortSignal.timeout(this.requestTimeout),
			method: "POST",
			mode: "cors",
			credentials: "include",
			headers: this.buildHeaders(),
			body: JSON.stringify(data)
		});
	}

	public downloadUrl(blobId: string) {
		return this.uri + "download.php?blob=" + encodeURIComponent(blobId);
	}

	/**
	 * The URL of a small version of an image, cropped to the given size
	 *
	 * The server answers with an error when the blob isn't an image or when it's too large.
	 *
	 * @param blobId
	 * @param width In pixels of the image, so twice the size on the page for a sharp image on most screens
	 * @param height
	 */
	public thumbUrl(blobId: string, width: number, height: number) {
		return `${this.uri}thumb.php?blob=${encodeURIComponent(blobId)}&w=${width}&h=${height}&zc=1`;
	}

	public pageUrl(path: string) {
		return `${this.uri}page.php/${path}`;
	}

	/**
	 * Default headers that will be added to each request
	 */
	public defaultHeaders : Record<string, string> = {
		'Content-Type': 'application/json'
	};

	private getDefaultHeaders() {

		const headers: Record<string, string> = {};
		for(const key in this.defaultHeaders) {
			headers[key] = this.defaultHeaders[key];
		}

		if(this.accessToken) {
			headers.Authorization =  "Bearer " + this.accessToken;
		}

		if(this.CSRFToken)
		{
			headers['X-CSRF-Token'] = this.CSRFToken;
		}
		return headers;
	}

	private buildHeaders(headers:Record<string, string> = {}) {
		return Object.assign(this.getDefaultHeaders(), headers);
	}

	/**
	 * Upload a file to the API
	 *
	 * XMLHttpRequest because Progress not possible ATM with fetch()
	 * @param file
	 */
	public upload(file: File, options: UploadOptions = {}): Promise<UploadResponse> {
		const notify = (msg: INotification) => {
			if (!options.silent) {
				Notifier.notify(msg);
			}
		};
		return new Promise((resolve, reject) => {
			if (options.signal?.aborted) {
				reject(new DOMException("Upload aborted", "AbortError"));
				return;
			}
			const maxFileSize = this.session?.capabilities['urn:ietf:params:jmap:core'].maxSizeUpload;
			if(maxFileSize && file.size > maxFileSize) {
				const text = t('File size exceeds the maximum of {max}.').replace('{max}', Format.fileSize(maxFileSize));
				reject(new Error(options.silent ? text : "Max size is too large"));
				notify({category:"status",variant:'error', title:file.name, text})
				return;
			}

			const xhr = new XMLHttpRequest();
			xhr.open(
				'POST',
				this.uri + "upload.php" + (this.debugParam ? '?' + this.debugParam : '')
			);
			xhr.withCredentials = true;

			Object.entries(this.buildHeaders({
				'X-File-Name': "UTF-8''" + encodeURIComponent(file.name),
				'Content-Type': file.type,
				'X-File-LastModified': Math.round(file.lastModified / 1000).toString()
			})).forEach(([key, value]) => xhr.setRequestHeader(key, value))
			const notification:INotification = {category:'progress',icon:{name:'upload'}, title:'Uploading', text: file.name};
			notification.onClose = () => {
				xhr.abort();
				Notifier.notify({category:"status",variant:'info', text: 'Upload aborted'});
			};
			const abort = () => xhr.abort();
			options.signal?.addEventListener("abort", abort);
			xhr.upload.onprogress = e => {
				options.onProgress?.(Math.min(e.loaded, file.size));
				if (e.lengthComputable) {
					notification.onProcessed?.(e.loaded, e.total);
					console.log(e.loaded, e.total);
				}
			};
			// When the request is done, closing the notification must not abort it. Progress events don't always reach the
			// total, for example for small files, so report the end to remove the progress notification.
			const finish = () => {
				options.signal?.removeEventListener("abort", abort);
				notification.onClose = undefined;
				notification.onProcessed?.(file.size, file.size);
			};
			xhr.onloadend = finish;
			// the user closed the progress notification
			xhr.onabort = () => reject(new DOMException("Upload aborted", "AbortError"));
			xhr.onload = () => {
				if (xhr.status === 401) {
					this.sessionExpired();
				}
				if (xhr.status > 201) {
					const text = xhr.statusText || 'Upload failed';
					notify({category:"status",variant:'error', text})
					reject(text);
					return;
				}
				try {
					notify({category:"status",variant:'success', text: 'Upload success'});
					resolve(Object.assign(JSON.parse(xhr.responseText), {file: file}))
				}
				catch (err) {
					notify({category:"status",variant:'warning', text: 'Invalid upload response'})
					reject(err);
				}
			};
			xhr.onerror = () => {
				notify({category:"status",variant:'error', text: 'Upload network error'})
				reject('Network error')
			};
			notify(notification);
			xhr.send(file);
		});
	}

	/**
	 * Upload multiple files to the API
	 *
	 * @example
	 * ```
	 * btn({
	 * 	type: "button",
	 * 	text: t("Attach files"),
	 * 	icon: "attach_file",
	 * 	handler: async () => {
	 *
	 * 		const files = await browser.pickLocalFiles(true);
	 * 		this.mask();
	 * 		const blobs = await client.uploadMultiple(files);
	 * 		this.unmask();
	 * 	  console.warn(blobs);
	 *
	 * 	}
	 * })
	 * ```
	 * @param files
	 */
	public uploadMultiple(files: File[]) : Promise<UploadResponse[]> {
		const p = [];
		for(let f of files) {
			p.push(this.upload(f));
		}
		return Promise.all(p);
	}


	/**
	 * Execute JMAP method
	 *
	 * Multiple calls will be joined together in a single call on the next event loop
	 *
	 * @param method
	 * @param params
	 * @param callId Make sure this ID is unique if you pass it
	 */
	public jmap(method: string, params: Object = {}, callId: string|undefined = undefined): Promise<any> {
		if(callId === undefined) {
			callId = "call-" + (++this._lastCallCounter)
		}
		this._lastCallId = callId;
		const promise: Promise<Object> = new Promise((resolve, reject) => {

			this._requestData[callId!] = {
				reject: reject,
				resolve: resolve,
				params: params,
				method: method
			}
		})

		this._requests.push([method, params, callId]);

		this.delayedJmap();

		return promise;
	}


	/**
	 * Performs the requests queued in the jmap() method
	 *
	 * @private
	 */
	private doJmap() {
		this.request(this._requests)
			.then((response) => {
				return response.json();
			})
			.then((responseData) => {

				responseData.forEach((response: [method: string, response: Object, callId: string]) => {

					const callId = response[2];

					if (!this._requestData[callId]) {
						//aborted
						console.debug("Aborted", callId, response);
						return true;
					}

					const success = response[0] !== "error";

					// The controllers refuse calls without a valid session with this error
					if (!success && (response[1] as any)?.type === "unauthorized") {
						this.sessionExpired();
					}

					if (success) {
						this._requestData[callId].resolve(response[1]);
					} else {
						this._requestData[callId].reject(response[1]);
					}

					delete this._requestData[callId];
				});
			}).catch((e) => {
				console.error(e);
				for(const callId in this._requestData) {
					// request level error: https://www.rfc-editor.org/rfc/rfc7807#section-3
					this._requestData[callId].reject({
						"type": "urn:ietf:params:go:error:connectionError",
						"status": 500,
						"detail": e ? `Error: type: ${e.name}, message: ${e.message}` :  "Connection error"

					});
					delete this._requestData[callId];
				}
			});

		this._requests = [];
	}

	/**
	 * When SSE is disabled we'll poll the server for changes every 2 minutes.
	 * This also keeps the token alive. Which expires in 30M.
	 */
	public updateAllDataSources(entities:string[]) {
		entities.forEach(function(entity) {

			const ds = jmapds(entity);
			ds.getState().then((state) => {
				if (state)
					ds.updateFromServer();
			});
		});
	}


	public startPolling(entities:string[]) {
		this.updateAllDataSources(entities);
		this.pollInterval = setInterval(() => {
			this.updateAllDataSources(entities);
		}, 60000);
	}

	public stopSSE() {
		if(this.SSEABortController) {
			this.SSEABortController.abort();
		}

		if(this.pollInterval) {
			clearInterval(this.pollInterval);
			this.pollInterval = undefined
		}
	}


	/**
	 * Initializes Server Sent Events via EventSource. This function is called in MainLayout.onAuthenticated()
	 *
	 * Note: disable this if you want to use xdebug because it will crash if you use SSE.
	 *
	 * @returns {Boolean}
	 */
	public async startSSE (entities?:string[]) {
		try {

			if(!entities) {
				 entities = e.getAvailable().filter(function(e) {
					// Search and user get lots of updates. We only update them when needed,
					return e.package != "legacy"  && e.name != "Search" && e.name != "User";
				}).map(entity => entity.name);
			}

			this.SSELastEntities = entities;

			if(!this.SSEEventsRegistered) {
				this.registerSSEEvents();
			}

			if (!window.navigator.onLine){
				console.log("SSE not stated because we're offline");
				return false;
			}

			const session = this.session;
			if(!session)
			{
				return;
			}

			if (!session.eventSourceUrl) {
				console.debug("Server Sent Events (EventSource) is disabled on the server.");
				this.startPolling(entities);
				return false;
			}

			console.debug("Starting SSE");

			// The entity names go in the POST body: in the query string they grew with every installed
			// entity until the URL hit the web server's request line limit (414).
			const url = this.uri + 'sse.php' + (this.debugParam ? '?'+this.debugParam : '');
			const headers = this.buildHeaders({'Content-Type': 'application/json'});


			this.SSEABortController = new AbortController()

			// let retry = 0;
			void fetchEventSource(url,{
				method: 'POST',
				body: JSON.stringify(entities),
				headers: headers,
				signal: this.SSEABortController.signal,
				onopen: async (response) => {
					if(response.status === 401) {
						this.sessionExpired();
						// Throwing stops retrying when the connection was aborted
						this.stopSSE();
						throw new Error("Session expired");
					}
					const contentType = response.headers.get('content-type');
					if(!contentType?.startsWith('text/event-stream')) {
						throw new Error(`Expected content-type to be text/event-stream, Actual: ${contentType}`);
					}
				},
				onmessage: (msg) => {

					// Ignore pings and empty messages. A parse error below would close the connection.
					if(msg.event == "ping" || !msg.data) {
						return;
					}

					let data;

					try {
						data = JSON.parse(msg.data);
					}catch(e) {
						console.warn(e);
						console.warn(msg.data);

						this.stopSSE();

						return;
					}
					for (let entity in data) {
						let ds = jmapds(entity);

						ds.getState().then(state => {
							if (!state || state == data[entity]) {
								//don't fetch updates if there's no state yet because it never was used in that case.
								return;
							}

							ds.updateFromServer();
						}).catch(e => {
							console.warn(e);
						})
					}

				},
				onclose: () => {
					// if the server closes the connection then retry.
					this.startSSE(entities);
				}
			})

		} catch (e) {
			console.error("Failed to start Server Sent Events. Perhaps the API URL in the system settings is invalid?", e);
		}
	}

	private registerSSEEvents() {
		this.SSEEventsRegistered = true;

		// Event source will stop when document is hidden. Other tab is selected. When coming back check all sources for
		// updates. Registered once as startSSE() is called again on every reconnect.
		document.addEventListener('visibilitychange', () => {
			if (!document.hidden && this.SSELastEntities) {
				this.updateAllDataSources(this.SSELastEntities);
			}
		});

		window.addEventListener('offline', () => {
			console.log("Closing SSE because we're offline")
			this.stopSSE();
		});

		window.addEventListener('online', () => {
			console.log("Starting SSE because we're online")
			this.startSSE(this.SSELastEntities!);
		});
	}
}

export const client = new Client();

