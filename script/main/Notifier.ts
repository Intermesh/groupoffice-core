import {
	comp,
	Observable,
	root,
	t,
	Button,
	btn,
	tbar,
	Window,
	win,
	INotification,
	h3,
	Notifier as GOUINotifier,
	list, store, Store, List, datasourcestore, Format, DefaultEntity, Component, Config
} from "@intermesh/goui";
import {jmapds, entities, principalDS, client} from "../index";
import {alertState} from "./AlertState.js";


export interface AlertEntity extends DefaultEntity{
	createdBy: string
	// data from db
	data:any
	// set client side by check(): the entity, or null when it no longer exists
	entityData:any
	// set client side by check(), see resolveNotification()
	notification?: INotification
	// set client side by check() when the entity and notification were loaded
	resolved?: boolean
	// entitytype  name
	entity: string
	entityId: string
	// is email sent
	isSent: boolean
	permissionLevel: number
	recurrenceId?: string
	// should email be send
	sendMail?: boolean
	// date when alert should no longer show
	staleAt: string
	tag: string
	// date: alert should not show before this date
	triggerAt: string
	userId: number
}

// "beforeshow"
// "beforenotify"

/**
 * The kind of sound. "email" and "reminder" can be muted separately in the user settings.
 */
type SoundType = 'question' | 'email' | 'reminder';

// The resources are next to the dist folder of this package
const resourcePath = new URL('../style/resources/', import.meta.url).href;
const iconPath = resourcePath + 'notify/';
const soundPath = resourcePath + 'sounds/';
const soundFiles: Record<SoundType, string> = {question: 'question', email: 'email', reminder: 'email'};
const defaultIcon = iconPath+'reminder.png'
const seconds = (when: Date) => Math.ceil((when.getTime() - (new Date()).getTime()) / 1000);
/** How often to check for alerts that became due or expired */
const checkInterval = 30000;


// Sound that the browser refused to play because the user didn't interact with the page yet.
// Only the last one is kept, so several notifications don't all play at once.
let pendingSound: (() => void) | undefined;

const playPendingSound = () => {
	const play = pendingSound;
	pendingSound = undefined;
	play?.();
};

// These events count as user activation. "pointerdown" doesn't for touch, so it's not used.
for (const ev of ['pointerup', 'keydown', 'touchend']) {
	window.addEventListener(ev, playPendingSound, {capture: true});
}

export class Notifier extends Observable {

	declare btn: Button
	private permissionRequest?: Promise<boolean>
	/** Text of the desktop notifications shown by key, so the same message isn't shown again on every check */
	private readonly notifiedTexts = new Map<string, string>()
	private readonly desktopNotifications = new Map<string, Notification>()
	private readonly store: Store<INotification>
	private panel!: Component
	private count = 0
	private alertCount = 0;
	/** All alerts of the user, including the ones that aren't due yet */
	private alertStore;
	/** The alerts that are shown, see check() */
	private readonly dueStore: Store<AlertEntity>
	/** The alerts of the last load */
	private alerts: AlertEntity[] = []
	/** IDs of the alerts in dueStore, so it only changes when other alerts are due. Undefined after a load. */
	private dueKey?: string
	/** Counts the loads, so a check that was waiting doesn't show the alerts of an older load */
	private loadCount = 0
	/** Runs the checks one after the other */
	private checking: Promise<void> = Promise.resolve()
	private checkIntervalId?: ReturnType<typeof setInterval>
	/** What each card shows, see updateCard() */
	private readonly cardContents = new WeakMap<Component, {title: string, text: string, textComp: Component}>()
	private msgList: List
	private notificationRenderers: {[entityType:string]: (alert:any, closeFn: ()=>void) => Promise<INotification | undefined> | INotification | undefined} = {};
	private lastCount: number = 0;
	private _keepButtonVisible = false;
	/** IDs of the alerts that were in the panel, see showNewAlerts() */
	private readonly shownAlertIds = new Set<string>();
	private alertsLoaded = false;
	constructor() {
		super();

		this.store = store<INotification>({data:[]});

		this.dueStore = store<AlertEntity>({data:[]});

		this.alertStore = datasourcestore({
			dataSource:jmapds<AlertEntity>('Alert'),
			// The count on the button, the desktop notifications and closing the push notifications depend on it, while
			// the panel with the list is usually closed
			reloadWhenHidden: true,
			onBeforeLoad: async (records: AlertEntity[]): Promise<any[]> => {
				// All alerts, also the ones that aren't due yet
				void this.closeDismissedPushNotifications(records);

				// The records are new objects, so check() loads the entities and notifications of the due ones again
				this.alerts = records;
				this.dueKey = undefined;
				this.loadCount++;
				void this.check();
				return records;
			}
		});

		// has child with cls "notifications"
		const sidePanel = comp({cls: 'notifications vbox', hidden:true},
			tbar({style:{paddingLeft:'0'}},
				btn({icon: "chevron_right", title: t("Close")}).on('click',() => {
					sidePanel.hide()
				}),
				'->',
				btn({icon: 'delete_sweep', title: t('Dismiss all')}).on('click', _=>{

					Window.confirm(t("Confirm"), t('Are you sure you want to dismiss all notifications?')).then(ok => {
						sidePanel.hide();
						ok && this.clear();
					});
				})
			),
			comp({flex: 1, cls: "scroll"},
			this.msgList = list({
				emptyStateHtml: '<div style="position:absolute;z-index:-1" class="goui-empty-state"><b>'+t('No notifications')+'</b></div>',
				store: this.store,
				renderer: (msg:any) => [this.card(msg)]
			}),
			list({
				emptyStateHtml: '',
				store: this.dueStore,
				// resolved in check(), because the row renderer of a list must be synchronous
				renderer: (alert: AlertEntity) => alert.notification ? [this.card(alert.notification)] : []
			})
			)
		);


		// shown when there are notifications, see updateCount()
		this.btn = btn({icon: "notifications", hidden: true}).on('click',_=>{
			sidePanel.hidden ? sidePanel.show() : sidePanel.hide();
		});

		// Hide the panel on a click outside it. The button toggles the panel itself, and menus opened from a notification
		// action are rendered outside the panel.
		const hideOnClickOutside = (ev: MouseEvent) => {
			const target = ev.target as Element;
			if(!sidePanel.el.contains(target) && !this.btn.el.contains(target) && !target.closest?.('.goui-dropdown')) {
				sidePanel.hide();
			}
		};
		sidePanel.on('show', () => window.addEventListener('mousedown', hideOnClickOutside));
		sidePanel.on('hide', () => window.removeEventListener('mousedown', hideOnClickOutside));

		GOUINotifier.on('notify',({msg})=>{

			// legacy code often doesn't pass a category
			const category = msg.category ?? 'message';

			// what is msg already exists?
			switch(category) {
				case 'status':
					return true; // goui toast
				case 'system':
				case 'error':
				case 'alarm':
				case 'message':
				case 'progress':
					if(category === 'alarm' || category === 'message') {
						this.desktopNotify(msg);
					}
					this.add(msg);
					sidePanel.show(); // open the panel for every new notification
			}

			return false; // prevent goui toast
		 });

		this.panel = sidePanel;
	}


	/**
	 * Dismiss an alert. It's removed from the panel right away, without waiting for the server.
	 */
	private closeAlert(alert: AlertEntity) {
		const record = this.dueStore.find(a => a.id == alert.id);
		if(record) {
			this.dueStore.remove(record);
			this.alertCount--;
			this.updateCount();
		}
		this.forget(alert);
		this.destroyAlert(alert);
	}

	/**
	 * Leave an alert out of the checks until the alert store reloads without it
	 */
	private forget(alert: AlertEntity) {
		this.alerts = this.alerts.filter(a => a.id != alert.id);
	}

	/**
	 * Show the alerts that are due and remove the ones that expired
	 *
	 * Runs after every load and every 30 seconds. An alert becomes due by the time passing, so it doesn't need a load
	 * from the server. A change on the server reloads the alert store. The text of the shown alerts is made again, as it
	 * may depend on the time, like "Starts in 5 minutes".
	 */
	private check(): Promise<void> {
		this.checking = this.checking
			.then(() => this.doCheck())
			.catch(e => console.warn("Failed to check the alerts", e));
		return this.checking;
	}

	private async doCheck() {
		const now = new Date(), loadCount = this.loadCount;
		const due = this.alerts.filter(alert => alertState(alert, now) === 'due' && jmapds(alert.entity)),
			unresolved = due.filter(alert => !alert.resolved),
			// the notifications of the others are rendered again
			rendered = due.filter(alert => alert.resolved && alert.notification);

		await Promise.all([
			...unresolved.map(alert => this.resolve(alert)),
			...rendered.map(alert => this.render(alert))
		]);
		if(loadCount !== this.loadCount) {
			return; // the check after the load shows the new alerts
		}

		const shown: AlertEntity[] = [];
		for(const alert of due) {
			if(!alert.resolved) {
				continue; // try again on the next check
			}
			if(!alert.entityData) {
				if(alert.entityId) {
					console.log(alert.entity + ' with id ' + alert.entityId + ' no longer exists, removing...');
					this.forget(alert);
					this.destroyAlert(alert);
				}
				continue;
			}
			if(alert.notification) {
				shown.push(alert);
			}
		}

		let redraw = false;
		for(const alert of rendered) {
			if(alert.notification && !this.updateCard(alert.notification)) {
				redraw = true;
			}
		}

		const key = shown.map(alert => alert.id).join(',');
		if(key === this.dueKey && !redraw) {
			return;
		}
		this.dueKey = key;
		// Close the desktop notifications of the alerts that expired
		for(const alert of this.dueStore.getArray()) {
			if(!shown.some(a => a.id == alert.id)) {
				this.closeDesktopNotification('alert-' + alert.id);
			}
		}
		this.dueStore.loadData(shown, false);
		this.alertCount = shown.length;
		this.updateCount();
		this.showNewAlerts(shown);
		void this.notifyAlerts(shown);
	}

	/**
	 * Load the entity and the notification of an alert
	 *
	 * When the entity no longer exists, entityData is null. After another error the alert stays unresolved, so the next
	 * check tries again.
	 */
	private async resolve(alert: AlertEntity) {
		try {
			alert.entityData = await jmapds(alert.entity).single(alert.entityId);
		} catch (e: any) {
			if(e?.error !== "Not found") {
				console.warn("Failed to fetch relation", e);
				return;
			}
			alert.entityData = null;
		}
		if(alert.entityData) {
			await this.render(alert);
		}
		alert.resolved = true;
	}

	/**
	 * Make the notification of an alert
	 *
	 * When it fails the alert keeps the notification it had, or isn't shown. The other alerts are shown.
	 */
	private async render(alert: AlertEntity) {
		try {
			const notification = await this.resolveNotification(alert);
			// the card that shows the previous notification
			notification.card ??= alert.notification?.card;
			alert.notification = notification;
		} catch (e) {
			console.warn("Failed to render alert", e, alert);
		}
	}

	/**
	 * Show the new text of a notification in the card that shows it, without drawing the list again. That would close a
	 * menu that the user opened and lose a click on the card.
	 *
	 * @return false when the card must be drawn again, because the title changed
	 */
	private updateCard(notification: INotification): boolean {
		const card = notification.card;
		if(!card) {
			return true; // not drawn yet, the list draws it with this notification
		}
		const shown = this.cardContents.get(card);
		if(!shown || shown.title !== (notification.title ?? '')) {
			return false;
		}
		if(shown.text !== notification.text) {
			shown.text = shown.textComp.text = notification.text;
		}
		return true;
	}

	/**
	 * Dismiss an alert on the server and close its desktop notification
	 *
	 * The alert store reloads when the server confirms the change.
	 */
	private destroyAlert(alert: AlertEntity) {
		this.closeDesktopNotification('alert-' + alert.id);
		void this.closePushNotifications(n => n.tag === 'alert-' + alert.id);
		void jmapds("Alert").destroy(alert.id);
	}

	/**
	 * Close the notifications that the service worker of the webpush module showed for the alerts of this user
	 *
	 * Closing them in code doesn't dismiss the alert, as the service worker only does that when the user closes them.
	 *
	 * @param filter which notifications to close
	 */
	private async closePushNotifications(filter: (n: Notification) => boolean) {
		try {
			const registration = await navigator.serviceWorker?.getRegistration();
			if(!registration) {
				return;
			}
			const userId = client.user.id;
			for(const n of await registration.getNotifications()) {
				// another user may have logged in in this browser before
				if(n.tag?.startsWith('alert-') && n.data?.userId == userId && filter(n)) {
					n.close();
				}
			}
		} catch (e) {
			console.warn("Couldn't close the push notifications", e);
		}
	}

	/**
	 * Close the push notifications of alerts that were dismissed elsewhere, like on another device
	 *
	 * @param records all alerts of the user
	 */
	private closeDismissedPushNotifications(records: AlertEntity[]) {
		const ids = new Set(records.map(a => 'alert-' + a.id));
		return this.closePushNotifications(n => !ids.has(n.tag));
	}

	/**
	 * Create the notification of an alert with the registered renderer of its entity
	 *
	 * Renderers may load data asynchronously. The result is used by both the notification panel and the desktop
	 * notification. When a renderer fails or returns nothing, the default renderer is used.
	 */
	private async resolveNotification(alert: AlertEntity): Promise<INotification> {
		const closeFn = () => this.closeAlert(alert);

		let notification: INotification | undefined;
		try {
			notification = alert.tag == "mention"
				? await this.renderMention(alert)
				: await this.notificationRenderers[alert.entity]?.(alert, closeFn);
		} catch (e) {
			console.warn("Failed to render alert", e, alert);
		}
		notification ??= this.defaultNotificationRenderer(alert, closeFn);

		notification.onClose ??= closeFn;
		notification.onClick ??= () => entities.get(alert.entity).goto(alert.entityId);

		return notification;
	}

	private async renderMention(alert: AlertEntity) : Promise<INotification> {

		const principal = alert.createdBy ? await principalDS.single(alert.createdBy).catch(() => undefined) : undefined;

		const entity = alert.entityData;
		let text = t("You were mentioned in a comment by {creator}.", "community", "comments")
			.replace("{creator}", principal?.name ?? t("Unknown user"));

		if(alert.data?.excerpt) {
			// the card shows the text as plain text
			text += "\n\n" + alert.data.excerpt;
		}

		return {
			title: entity.name || entity.title || entity.description || alert.entity,
			text,
			icon: {name: 'comment', color: 'purple'},
			category: 'event',
			time: new Date(alert.triggerAt)
		};
	}

	async load() {
		if(!this.panel.rendered) {
			root.items.add(this.panel);
		}

		this.checkIntervalId ??= setInterval(() => void this.check(), checkInterval);

		return this.alertStore.load();
	}

	/**
	 * Register a renderer for a specific entity type
	 * @param entityType
	 * @param renderer
	 */
	regRenderer(entityType:string, renderer: (alert: AlertEntity, closeFn: ()=>void) => Promise<INotification | undefined> | INotification | undefined) {
		this.notificationRenderers[entityType] = renderer;
	}

	private clear(){
		// this.notifications.forEach(msg => {
		// 	msg.el.remove(); // todo
		// });
		this.store.clear();
		this.count = 0;
		this.updateCount();
	}

	private updateCount(){
		const c = (this.alertCount + this.count);
		if(c > this.lastCount && !go.User.mute_reminder_sound) {
			this.playSound('reminder');
		}
		this.btn.el.dataset.count = ''+(c>0?c:'');
		this.lastCount = c;
		// nothing to show, so the button and the panel go away
		this.updateButton();
		if(c <= 0) {
			this.panel.hide();
		}
	}

	/**
	 * Shows the button also when there are no notifications, like while the tour points at it
	 */
	set keepButtonVisible(keep: boolean) {
		this._keepButtonVisible = keep;
		this.updateButton();
	}

	get keepButtonVisible(): boolean {
		return this._keepButtonVisible;
	}

	private updateButton() {
		this.btn.hidden = this.lastCount <= 0 && !this._keepButtonVisible;
	}

	private add(msg: INotification) {
		if(msg.tag) {
			const oldMsg = this.store.find(v => v.tag == msg.tag);
			console.log(oldMsg);
			if(oldMsg) this.remove(oldMsg);
		}
		this.store.add(msg);
		this.msgList.onStoreLoad();
		this.count++;
		this.updateCount();
	}

	/**
	 * Remove a notification from the notification panel
	 *
	 * @param msg the notification or one with the same tag
	 * @param silent don't call onClose, for example when the notification is postponed instead of dismissed
	 */
	close(msg: INotification, silent = false) {
		// remove from list, if in list. otherwise its an alert
		const existing = this.store.has(msg) ? msg : (msg.tag ? this.store.find(v => v.tag === msg.tag) : undefined);
		if(existing) {
			this.remove(existing);
		}
		if(msg.tag) {
			// so it's shown again when it returns
			this.closeDesktopNotification(msg.tag);
		}
		if(!silent) {
			msg.onClose?.();
		}
	}

	private remove(msg:INotification) {
		// a progress notification may report its end more than once
		if(!this.store.has(msg)) {
			return;
		}
		this.store.remove(msg);
		this.msgList.onStoreLoad();
		this.count--;
		this.updateCount();
	}

	/**
	 * Ask the user once per session for permission to show desktop notifications
	 *
	 * Browsers only show the permission prompt after a user action, so the user presses "Ok" in a dialog first.
	 *
	 * @return true if desktop notifications may be shown
	 */
	initNotifications(): Promise<boolean> {
		if (!('Notification' in window) || !isSecureContext) {
			return Promise.resolve(false);
		}
		if (Notification.permission !== 'default') {
			return Promise.resolve(Notification.permission === 'granted');
		}
		// Window.alert() has no button, while the text asks to press "Ok"
		this.permissionRequest ??= new Promise<void>(resolve => {
				const w = win({
						title: t("Setup notifications"),
						modal: true,
						width: 600,
						listeners: {
							close: () => resolve()
						}
					},
					comp({
						cls: "pad",
						text: t("Please choose if you'd like to allow desktop notifications by Group-Office after pressing 'Ok'.")
					}),
					tbar({},
						"->",
						btn({
							cls: "filled primary",
							text: t("Ok"),
							handler: () => w.close()
						})
					)
				);
				w.show();
			})
			.then(() => Notification.requestPermission())
			.then(p => p === 'granted')
			.catch(() => false);

		return this.permissionRequest;
	}

	/**
	 * Show a desktop notification of the browser for a notification
	 *
	 * The same text with the same key is shown only once, until the notification is removed in GroupOffice.
	 *
	 * @param msg the notification
	 * @param key identifies the notification, defaults to its tag
	 */
	private desktopNotify(msg: INotification, key = msg.tag) {
		if (!('Notification' in window) || !isSecureContext || Notification.permission === 'denied' || !msg.text) {
			return;
		}

		const body = msg.text.stripTags();
		if(key) {
			if(this.notifiedTexts.get(key) === body) {
				return;
			}
			this.notifiedTexts.set(key, body);
		}

		void this.initNotifications().then(granted => {
			if(!granted) {
				return;
			}
			try {
				if(key) {
					this.desktopNotifications.get(key)?.close();
				}
				const n = new Notification(msg.title || t("Reminders"), {
					body,
					tag: key,
					icon: msg.icon?.link ?? defaultIcon
				});
				n.addEventListener("click", () => {
					window.focus();
					n.close();
					msg.onClick?.();
				});
				if(key) {
					this.desktopNotifications.set(key, n);
					n.addEventListener("close", () => {
						if(this.desktopNotifications.get(key) === n) {
							this.desktopNotifications.delete(key);
						}
					});
				}
			} catch (e) {
				// Mobile browsers only allow notifications from a service worker
				console.warn("Desktop notification failed", e);
			}
		});
	}

	private async hasPushSubscription(): Promise<boolean> {
		try {
			const registration = await navigator.serviceWorker?.getRegistration();
			return !!(await registration?.pushManager?.getSubscription());
		} catch {
			return false;
		}
	}

	private closeDesktopNotification(key: string) {
		this.notifiedTexts.delete(key);
		this.desktopNotifications.get(key)?.close();
		this.desktopNotifications.delete(key);
	}

	/**
	 * Show desktop notifications for alerts that weren't shown yet
	 */
	/**
	 * Open the panel when an alert comes in that wasn't shown before
	 *
	 * Not on the first load, because the alerts stay until they are dismissed and the panel would open on every page load.
	 */
	private showNewAlerts(alerts: AlertEntity[]) {
		let hasNew = false;
		for(const alert of alerts) {
			if(alert.notification && !this.shownAlertIds.has(alert.id)) {
				this.shownAlertIds.add(alert.id);
				hasNew = true;
			}
		}

		if(hasNew && this.alertsLoaded) {
			this.panel.show();
		}
		this.alertsLoaded = true;
	}

	private async notifyAlerts(alerts: AlertEntity[]) {
		// With a push subscription of the webpush module the alerts are pushed to the browser by the server
		if(await this.hasPushSubscription()) {
			return;
		}

		for(const alert of alerts) {
			if(!alert.entityData || (alert.data && "progress" in alert.data)) {
				continue;
			}
			const key = 'alert-' + alert.id;
			const notification = alert.notification;
			if(!notification || notification.category === 'progress' || this.notifiedTexts.has(key)) {
				continue;
			}
			this.desktopNotify(notification, key);
		}
	}

	private defaultNotificationRenderer(alert:any, closeFn: () => void): INotification {

		const entity = alert.entityData;

		let icon = alert.data.icon;
		if(!icon) {
			// oldcode: remove this when the old code for link configs is updated
			const oldIconClass = entities.getLinkConfig(alert.entity)?.iconCls;
			if (oldIconClass) {
				let parts = oldIconClass.split(' ');
				icon = {
					name: parts[1].replace('ic-', ''),
				} as any;
				if (parts[2]) icon.color = parts[2];
				// end of oldcode
			}
		}

		let text = alert.data.body ?? Format.dateTime(alert.triggerAt);

		if(alert.data) {
			if("progress" in alert.data) {
				text = t("Progress") + " " + alert.data.progress + "%";
			// } else {
			// 	text += ": " + JSON.stringify(alert.data, undefined, 1);
			}
		}

		return {
			title: alert.data && alert.data.title ? alert.data.title : entity.name || entity.title || entity.description || alert.entity,
			text,
			icon: icon ?? {name: 'notifications'},
			category: ("progress" in alert.data) ? 'progress' : 'event',
			...(alert.triggerAt && { time: new Date(alert.triggerAt) }),
			...(alert.staleAt && { stale: new Date(alert.staleAt) })
		} as INotification
	}

	private card(msg: INotification)
	{
		const rm = () => this.close(msg);
		const text = comp({text:msg.text});
		const items: Component[] = [text];
		const actions = [msg.actions?.primary,msg.actions?.secondary].filter(Boolean);
		if(msg.category==='progress') {
			const bar = comp({tagName:'progress'});
			items.push(bar);
			msg.onProcessed = (loaded, total) => {
				bar.el.max = total;
				bar.el.value = loaded;
				if(loaded >= total) this.remove(msg); // done!
			};
		}


		const card = comp({cls:msg.variant||''},
			h3({text:msg.title},
				comp({tagName:'i',cls:'icon',text: msg.icon?.name, style:{color:msg.icon?.color}}),
				btn({icon:'close', title:t('Close'), hidden: msg.category==='system'})
					.on('click',(ctx) => { rm(); ctx.ev.stopPropagation(); })
			),
			...items,
			...(actions.length ? [comp({},...Object.values(actions).map(a =>
				// the button is passed so an action can align a menu to it
				btn({text:a!.text, icon:a!.icon}).on('click', ({target, ev})=>{
					ev.stopPropagation();
					(a!.run as (button: Button) => void)(target);
				})))] : [])
		);

		// if (msg.time && msg.time > now) {
		// 	setTimeout(() => {card.show()}, seconds(msg.time)*1000);
		// }
		if(msg.stale) {
			const ms = seconds(msg.stale) * 1000;
			// Browsers run a timeout of more than 2^31 - 1 ms (24.8 days) at once. check() removes the cards of expired alerts.
			if(ms <= 2147483647) {
				setTimeout(() => {card.remove()}, ms);
			}
		}
		msg.card = card; // possible ref for changes
		this.cardContents.set(card, {title: msg.title ?? '', text: msg.text, textComp: text});

		return card.on('render', e => {
			if(msg.onClick) {
				// the click usually opens the item of the notification, so close the panel and dismiss the notification
				e.target.el.on('click', () => {
					this.panel.hide();
					msg.onClick!();
					this.close(msg);
				});
			}
		})
	}

	/**
	 * Play a notification sound unless the user muted it in the settings
	 *
	 * Browsers only play sound after the user interacted with the page. Until then the last sound is kept and played on the next interaction.
	 *
	 * @param type "email" and "reminder" can be muted separately
	 */
	playSound(type: SoundType = 'question') {
		if(!GO.util.empty(go.User.mute_sound) ||
			(type === 'email' && go.User.mute_new_mail_sound) ||
			(type === 'reminder' && go.User.mute_reminder_sound)) {
			return;
		}
		const play = () => {
			new Audio(soundPath + soundFiles[type] + '.mp3').play().catch((e) => {
				if (e.name === 'NotAllowedError') {
					// retry on the next user interaction
					pendingSound = play;
				} else {
					console.warn("Could not play notifier sound: " + e.message);
				}
			});
		};

		if (navigator.userActivation?.hasBeenActive ?? true) {
			play();
		} else {
			pendingSound = play;
		}
	}
}
