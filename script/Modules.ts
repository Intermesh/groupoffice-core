import {Avatar, BaseEntity, ClassTypeOf, Component, EntityID, Field, MaterialIcon, router, t, translate} from "@intermesh/goui";
import {client, JmapDataSource} from "./jmap/index.js";
import {entities, Entity, EntityRelation} from "./Entities.js";
import {onExtReady} from "./util/ExtReady.js";
import {User} from "./auth";
import {DetailPanel} from "./components/DetailPanel.js";
import {LanguageField} from "./components/form/LanguageField.js";
import {AppSettingsPanel, moduleSystemSettings, main, moduleSettings,} from "./main/index.js";
import {CustomField} from "./customfields/index.js";
import {collectExtensions, mergeModuleConfig} from "./ModuleExtensions.js";
import {importModules, preloadModule} from "./ModuleLoader.js";
import {mergeModuleConfig} from "./ModuleExtensions.js";

export type EntityFilterType = "string" | "number" | "date" | "select" | "link";
export interface EntityFilterConfig {
	type: EntityFilterType | ClassTypeOf<Field<any>> | string,
	typeConfig?: Record<string, any>,
	title: string,
	multiple?: boolean,
	wildcards?: boolean,
	customfield?: CustomField,
	options?: {
		value: any,
		title: string
	}[]
}

export interface EntityFilter extends EntityFilterConfig {
	name: string
}

export interface EntityLink {
	/**
	 * Filter key. For contacts there's "isOrganization" for example.
	 */
	filter?: string;
	/**
	 * Human friendly title for menu's. Defaults to t(entity.name)
	 */
	title?: string;
	/**
	 * CSS class to render the icon
	 */
	iconCls: string;
	/**
	 * Use this link only for the search filter. Used for comments.
	 */
	searchOnly?: boolean;
	/**
	 * Create a window that will create a new linked item of this type
	 *
	 * @param entity
	 * @param entityId
	 */
	linkWindow?: (entityName: string, entityId: EntityID, entity:any, detailPanel:DetailPanel) => any;


	/**
	 * Return a detail component to show a linked entity of this type
	 */
	linkDetail: () => DetailPanel;

	linkDetailCards?: () => Component[]
}
export interface EntityConfig {
	/**
	 * Entity name
	 *
	 * eg. "Contact"
	 */
	name: string;
	/**
	 * Human friendly title for the entity
	 *
	 * If not given it will default to t(entity.name);
	 */
	title?: string;
	/**
	 * Available linking options.
	 *
	 * In most cases there will be one but for example a contact as one extra for organizations. The "filter" option is
	 * used to differentiate the two.
	 */
	links?: EntityLink[];
	/**
	 * Custom filters for the entity
	 */
	filters?: Record<string, EntityFilterConfig>

	relations?: Record<string, EntityRelation>


	permissions?: { value:number, name: string }[]

	/**
	 * Override field set dialog for an entity
	 * @deprecated
	 */
	customFields?: {
		fieldSetDialog: string
	}

	/**
	 * Method to route to the entity
	 */
	goto?: (id:EntityID)=>void,

}

export type MainPanelConfig<T extends typeof Component<any> = typeof Component<any>> = {

	/**
	 * Panel title used in launcher and pinned tabs
	 */
	title: string,

	/**
	 * CSS class of the button in the launcher. Without it the button shows the module icon.
	 * With it the module icon is left out, so the class can set its own background-image in the module stylesheet.
	 */
	cls?: string,

	/**
	 * The panel component
	 */
	cmp: T,

	/**
	 * The routes that belong to this panel
	 * The this type of the router functiuon will be scoped to the panel component you pass.
	 *
	 * Note that the index of the routes map is a regex string and you need to escape backslashes.
	 *
	 * ```
	 * routes: {
	 * 				'^calendar/(month|list|week|day|year)/(\\d{4}-\\d{2}-\\d{2})$'(span, ymd){
	 *
	 * 				}
	 * }
	 * ```
	 */
	routes?: Record<string, (this: InstanceType<T>, ...args: string[]) => Promise<any> | any>
}

type CmpMap = Record<string, typeof Component<any>>

type PanelsMap<T extends CmpMap> = {
	[K in keyof T]: MainPanelConfig<T[K]>
}

/**
 * Module configuration
 */
export interface ModuleConfig<T extends CmpMap>  {
	/**
	 * Module package name
	 */
	package: string;
	/**
	 * Module name
	 */
	name: string;
	/**
	 * Init function. Is called when the main Group-Office page loads
	 */
	init?: () => void;
	/**
	 * Registered module entities
	 */
	entities?: (string | EntityConfig)[];

	/**
	 * Panels added to the main screen
	 */
	panels?: PanelsMap<T>

	/**
	 * Panels added to the user settings dialog
	 */
	userSettingsPanels?: (typeof AppSettingsPanel)[]

	/**
	 * Panels added to the sustem settings dialog
	 */
	systemSettingsPanels?: (new () => Component)[]

	/**
	 * Additions to what other modules show, by extension point
	 *
	 * The module that offers a point names it and gives the type of its items, like "community/email/emailActions" for
	 * the actions on an e-mail. That module reads them with {@link Modules.getExtensions()}, so it doesn't need to know
	 * the modules that add to it.
	 */
	extensions?: Record<string, unknown[]>

	/**
	 * Used by legacy ExtJS module. It will render as a main panel
	 * @deprecated
	 */
	mainPanel?:any
	/**
	 * used as main panel title
	 *
	 * @deprecated
	 */
	title?:string,

	/**
	 * Main panel config
	 * @deprecated
	 */
	panelConfig?:any

	/**
	 * The permission level the user needs on the module to see the legacy main panel. Defaults to read.
	 *
	 * @deprecated
	 */
	requiredPermissionLevel?: number

	/**
	 * Init function. Is called when the main Group-Office page loads
	 * @deprecated
	 */
	initModule?: () => void;


	/**
	 * Extra custom field types classes
	 *
	 * @deprecated
	 */
	customFieldTypes?: string[]

	/**
	 * @deprecated
	 */
	selectDialogPanels?: any

}

// for using old components in GOUI
declare global {
	var GO: any;
	var go: any;
	var Ext: any;
	var BaseHref: string;

	var GOUI: any;
	var groupofficeCore: any;
}


export interface Module extends BaseEntity {
	id: EntityID
	title: string
	name: string,
	package: string,
	/**
	 * Available rights.
	 *
	 * eg. "mayRead", "mayManage", "mayChangeGroups" etc
	 */
	rights: string[],
	settings: Record<string, any>

	/**
	 * Available rights of the current user
	 */
	userRights: Record<string, boolean>,

	/**
	 * Rights per groupId (groupId is the key)
	 */
	permissions: Record<EntityID, {rights: Record<string, boolean>}>

	/**
	 * Permission level of the current user
	 *
	 * @deprecated Use userRights
	 */
	permissionLevel?: number,
	version: number,

	/**
	 * Entities of the module
	 */
	entities: Record<string, Entity>,
	enabled: boolean
	/**
	 * goui, extjs3
	 */
	views: string[],

	/**
	 * URL of the page about the module in the user documentation
	 */
	documentationUrl?: string | null

}

export const moduleDS = new JmapDataSource<Module>("Module");

class Modules {

	private clientModules: Record<string, ModuleConfig<any>> = {};
	private serverModules: Record<string, Module> = {};

	private async legacyInit(): Promise<any> {

		Ext.Ajax.defaultHeaders = {'Accept-Language': GO.lang.iso, 'Authorization': 'Bearer ' + client.accessToken};

		// stuff that mainlayout did on boot
		const goui = "@intermesh/goui",
			groupofficeCore = "@intermesh/groupoffice-core";

		window.GOUI = await import(goui);
		window.groupofficeCore = await import(groupofficeCore);

		await new Promise((resolve, reject) => {
			const script = document.createElement('script');
			// The scripts change on upgrades and module installs and contain the settings, language and modules of the user
			const cacheKey = [
				client.session!.version,
				client.session!.cacheClearedAt,
				client.user.id,
				client.user.modifiedAt
			].join("-");
			script.src = "views/goui/legacyscripts.php?v=" + encodeURIComponent(cacheKey);
			script.onload = resolve;
			script.onerror = reject;
			document.head.appendChild(script);
		});

		// all entities should be registered now so we populate them with server info
		entities.init()

		await go.User.onLoad(client.session);

		go.browserStorage.connect().finally(function() {
			Ext.QuickTips.init();
			Ext.apply(Ext.QuickTips.getQuickTip(), {
				dismissDelay: 0,
				maxWidth: 500
			});
		});

		//load state
		if(!GO.util.isMobileOrTablet()) {
			Ext.state.Manager.setProvider(new GO.state.HttpProvider());
		} else
		{
			Ext.state.Manager.setProvider(new Ext.state.CookieProvider({
				expires: new Date(new Date().getTime()+(1000*60*60*24*30)), //30 days
			}));
		}

		// applyTheme() in Client set the class of the compact theme, which sets the root font size
		window.GOUI.DateTime.staticInit(go.User.language.substring(0,2), go.User.firstWeekday);

		GO.util.density = parseFloat(window.getComputedStyle(document.documentElement).fontSize) / 10;

		// manually call the document ready
		Ext.fireDocReady();

		await go.User.loadLegacyModuleScripts();
		// this init depends on modules being loaded
		await go.customfields.CustomFields.init()
		go.User.loadLegacyModules()

		GO.checker = new GO.Checker();
		GO.checker.init();


	}


	/**
	 * Loads module script before being authenticated
	 */
	public async loadCapabilities() {

		const capabilities = await client.getCapabilities();

		LanguageField.languages = capabilities.languages;

		document.title = capabilities.title;

		this.applyCustomStyle(capabilities.settings);
		this.removeAvatarColor(capabilities.settings);

		const gouiModules = capabilities.modules.filter((m:any) => {
			return m.entry;
		});

		// One by one, each with its own translations, because the scripts translate when they register
		await importModules(gouiModules, GO.lang, entry => import(entry), preloadModule);
	}

	private applyCustomStyle(settings:any) {
		// No ";" between the rules: it would become part of the next selector and invalidate the dark rule
		let style = "<style> :root, body {";
		style += this.printCustomStyle(settings, 'Color') + "}";
		style += "body.dark{" + this.printCustomStyle(settings, 'Dark');
		style += "}</style>";

		document.head.insertAdjacentHTML('beforeend', style);

		// The colours are in the style block above, not on the body, so take the main colour from the settings.
		// Without one, keep the colour that index.php printed.
		const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
		if(themeColor && settings.primaryColor) {
			themeColor.content = "#" + settings.primaryColor;
		}
	}

	/**
	 * Avatars don't use the main colour, which is the colour of the header. go.util.avatar() in ExtJS does the same,
	 * so a person has the same colour in both views.
	 */
	private removeAvatarColor(settings:any) {
		const primaryColor = settings.primaryColor || "0277BD";
		Avatar.colors = Avatar.colors.filter(c => c !== primaryColor);
	}

	private printCustomStyle(settings:any, theme = 'Color') {

		const vars:any = {
			'--fg-main': 'primary',
			'--c-primary': 'secondary',
			'--c-secondary': 'tertiary',
			'--c-accent': 'accent'
		}

		let style = "";
		for(const css in vars) {
			const prefix = vars[css];
			const varName = prefix + theme;
			if(settings[varName]) {

				style += `${css}: #${settings[varName]};\n`;
			}
		}
		return style;
	}


	/**
	 * Initializes after the user is authenticated.
	 *
	 * It populates the serverModules entities from the JMAP server.
	 */
	public async init() {

		this.register({
			name: "core",
			package: "core",
			entities: [
				{name: "AppPassword"},
				{
					name: 'Alert',
					relations: {
						user: {store: "Principal", fk:'userId'}
					}
				},
				{
					name: 'Group',
					relations: {
						users: {store: "Principal", fk: "users"},
						user: {store: "Principal", fk:'isUserGroupFor'}
					}
				},

				{
					name: 'User',
					filters: {
						text: {
							wildcards: false,
							type: "string",
							multiple: false,
							title: t("Query")
						},
						comment: {
							title: t("Comment"),
							multiple: true,
							type: 'string'
						},
						commentedat: {
							title: t("Commented at"),
							multiple: false,
							type: 'date'
						},
						modifiedat: {
							title: t("Modified at"),
							multiple: false,
							type: 'date'
						},
						modifiedBy: {
							title: t("Modified by"),
							multiple: true,
							type: 'string'
						},
						createdat: {
							title: t("Created at"),
							multiple: false,
							type: 'date'
						},
						createdby: {
							title: t("Created by"),
							multiple: true,
							type: 'string'
						},
						username: {
							title: t("Username"),
							multiple: true,
							type: 'string'
						},
						displayName: {
							title: t("Display name"),
							multiple: true,
							type: 'string'
						},
						email: {
							title: t("E-mail"),
							multiple: true,
							type: 'string'
						},
					}

				},
				'Principal',
				'Field',
				{
					name: 'FieldSet',
					title: t("Custom field set")
				},
				'Module',
				{
					name: 'Link',
					relations: {
						to: {store: "Search", fk: "toSearchId"}
					}
				},
				'Search',
				'EntityFilter',
				'SmtpAccount',
				'EmailTemplate',
				'PdfTemplate',
				'ImportMapping',
				'CronJobSchedule',
				{
					name: 'AuthAllowGroup',
					relations: {
						group: {store: "Group", fk:'groupId'}
					}
				},
				'OauthClient',
				'SpreadSheetExport'
			],


// for legacy extjs3 modules
			customFieldTypes: [
				"go.customfields.type.Checkbox",
				"go.customfields.type.Date",
				"go.customfields.type.DateTime",
				"go.customfields.type.EncryptedText",
				"go.customfields.type.FunctionField",
				"go.customfields.type.Group",
				"go.customfields.type.Html",
				"go.customfields.type.MultiSelect",
				"go.customfields.type.Attachments",
				"go.customfields.type.Notes",
				"go.customfields.type.Number",
				"go.customfields.type.Select",
				"go.customfields.type.Text",
				"go.customfields.type.TextArea",
				"go.customfields.type.Data",
				"go.customfields.type.User",
				"go.customfields.type.YesNo",
				"go.customfields.type.TemplateField"
			]

		});


		// Load the server module entities
		const addModule = (m:Module) => {
			if (!m.package) {
				m.package = "legacy";
			}
			const id = m.package + "/" + m.name;
			this.serverModules[id] = m;
		};

		await moduleDS.get().then( serverMods => {
			serverMods.list.map(addModule)
		});

		// When changes are made to the module settings for example via system setings, we update our collection.
		moduleDS.on("change", ev => {
			ev.changes.updated?.forEach(async (moduleId)=> {
				const m = await moduleDS.single(moduleId);
				addModule(m);
			});

			ev.changes.created?.forEach(async (moduleId)=> {

				// todo, this probably needs a whole reload
				const m = await moduleDS.single(moduleId);
				addModule(m);
			});

			ev.changes.destroyed?.forEach( (moduleId)=> {
				// todo, this probably needs a whole reload
			});
		})


		await this.legacyInit();

		this.initModules();

		main.notifier.regRenderer('Module', (alert, closeFn) => {
			if(!alert.data.link) return; // is downloadable export

			return {
				title: alert.data.title,
				text: alert.data.body, // file name
				icon: {name:'import_export', color: 'green'},
				category: 'event',
				actions:{
					primary:{text:t('Download'), icon:'download_2', run: ()=>{window.open(alert.data.link)}}
				}
			}
		});


		GO.mainLayout.fireEvent('authenticated', this, go.User);
		GO.mainLayout.fireReady();
	}

	private initModules() {

		this.getAvailable().forEach(m => {

			const id = m.package + "/" + m.name,  config = this.clientModules[id];

			if(!config) {
				return;
			}

			translate.load(GO.lang[m.package]?.[m.name], m.package, m.name);

			if(config.panels) {
				for(let panelId in config.panels) {
					const p = config.panels[panelId];

					// The router runs only the first matching route, so add the panel's own routes before the
					// "^panelId$" route that main.addPanel() adds. Otherwise a route that also matches the bare
					// panel ID never runs.
					if(p.routes) {
						for(let route in p.routes) {

							router.add(new RegExp(route), (...args) =>{
								return translate.withModule(config.package, config.name, () =>
									// @ts-ignore
									p.routes![route].bind(main.openPanel(panelId) as unknown as T)(...args)
								);
							});
						}
					}

					main.addPanel(config.package, config.name, {...p, id: panelId, callback: () => new p.cmp});
				}
			}

			config.userSettingsPanels?.forEach(p => {
				moduleSettings.addPanel(p, config.package, config.name);
			})

			config.systemSettingsPanels?.forEach(p => {
				moduleSystemSettings.addPanel(config.package, config.name, p);
			})


			//legacy
			GO.moduleManager.onAddModule(config.name);
			if(config.initModule) {
				config.initModule.call(go.Modules);
			}

			if (config.init) {
				config.init();
			}

		});


	}


	/**
	 * Public data of a module for before login, like the sign-in buttons of the login screen
	 *
	 * The server module provides it with getLoginData(). Undefined when the module has none.
	 */
	public async getLoginData<T = any>(pkg: string, name: string): Promise<T | undefined> {
		const capabilities = await client.getCapabilities();
		return capabilities.modules.find(m => m.package === pkg && m.name === name)?.loginData;
	}

	public getConfig(pkg:string, name:string) {
		return this.clientModules[pkg + "/" +name] ?? undefined;
	}


	/**
	 * Register a module so it's functionally is added to the GUI
	 *
	 * @param config
	 */
	public register<T extends CmpMap>(config: ModuleConfig<T>) {

		const id = config.package + "/" + config.name;

		const existing = this.clientModules[id];
		if(existing) {
			// like a legacy module with its entities in its ExtJS script and its extensions in its GOUI script
			const conflicts = mergeModuleConfig(existing, config);
			if(conflicts.length) {
				console.warn(id + " already registered with " + conflicts.join(", "), config);
			}
		} else {
			this.clientModules[id] = config;
		}

		if (config.entities) {
			config.entities.forEach(function (entityCfg) {

				if(typeof entityCfg == "string") {
					entityCfg = {name: entityCfg};
				}

				entities.register({...entityCfg, package: config.package, module: config.name});
			});
		}

		if(config.mainPanel) {
			this.addLegacyMainPanel(config);
		}
	}

	/**
	 * Add the main panel of a legacy module when the user may use it
	 *
	 * Module scripts register before the server modules are loaded. Ext's document ready fires after they are loaded
	 * in legacyInit(), so the rights are known then. Legacy module scripts are loaded for all modules, also the ones
	 * the user has no access to.
	 */
	private addLegacyMainPanel(config: ModuleConfig<any>) {
		onExtReady(() => {
			const mod = this.get(config.package, config.name);
			if(!mod || !mod.enabled || !mod.userRights.mayRead) {
				return;
			}

			if(config.requiredPermissionLevel && (mod.permissionLevel ?? 0) < config.requiredPermissionLevel) {
				return;
			}

			main.addLegacyPanel(config.package, config.name, config.title!, config.mainPanel, config.panelConfig ?? {});
		});
	}

	/**
	 * Add a system settings panel
	 *
	 * @deprecated
	 * @param pkg
	 * @param module
	 * @param id
	 * @param title
	 * @param icon
	 * @param callback
	 */
	public addSystemSettingsPanel(pkg: string, module: string, id:string, title: string,  icon: MaterialIcon, callback: () => Component | Promise<Component>) {

		console.error("Deprecated addSystemSettings() call")
	}

	/**
	 * The additions of the modules to an extension point, see {@link ModuleConfig.extensions}
	 *
	 * Only those of modules the current user may use, in the order the modules registered.
	 *
	 * @param point The name of the extension point, like "community/email/emailActions"
	 */
	public getExtensions<T>(point: string): T[] {
		return collectExtensions<T>(Object.values(this.clientModules), point, (pkg, name) => this.isAvailable(pkg, name));
	}

	/**
	 * Get all modules
	 */
	public getAll() : Module[] {
		return Object.values(this.serverModules);
	}

	/**
	 * Get all modules
	 */
	public getAvailable(user?:User, right:string = "mayRead") : Module[] {
		return Object.values(this.serverModules).filter(m => this.isAvailable(m.package, m.name, user, right));
	}

	/**
	 * Check if the current user, or the given user, has this module
	 */
	public isAvailable(pkg:string, name:string, user?:User, right:string = "mayRead") : boolean {

		if(!this.getConfig(pkg, name)) {
			// no client module
			return false;
		}


		const mod = this.get(pkg, name);
		if(!mod || !mod.enabled) {
			return false;
		}

		if(!user || user.id === client.user.id) {
			// checking for current user
			return mod.userRights[right];
		} else {
			// administrators have all modules
			if(user.isAdmin) {
				return true;
			}

			//if a user is given we must check the groups
			for(let groupId in mod.permissions) {
				const allowed = mod.permissions[groupId]?.rights?.[right];

				if(allowed && user.groups?.some((g:EntityID) => g == groupId)) {
					return true;
				}
			}
		}

		return false;
	}

	/**
	 * Get a module
	 *
	 * @param pkg
	 * @param name
	 */
	public get(pkg:string, name:string) : Module | undefined {
		return this.serverModules[pkg + "/" + name];
	}
}

export const modules = new Modules();






