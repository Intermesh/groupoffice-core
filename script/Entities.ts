import {EntityConfig, EntityFilter, EntityLink, modules} from "./Modules.js";
import {EntityID, router, t} from "@intermesh/goui";
import {customFields, CustomField} from "./customfields/index.js";

export type EntityRelation = {store: string, fk: string};

export interface Entity {
	/**
	 * Name
	 *
	 * eg. "User"
	 */
	name: string,

	/**
	 * Default ACL for new entities
	 */
	defaultAcl?: Record<string, number>,
	/**
	 * Default ACL ID
	 */
	defaultAclId?: EntityID,
	/**
	 * ACL owners have their own ACL list. Unlike ACL Items.
	 *
	 * eg. AddressBook is an ACLOwner and Contasct an ACLItem
	 */
	isAclOwner: boolean,

	/**
	 * Custom field support
	 */
	supportsCustomFields: boolean,
	/**
	 * Files supprot
	 */
	supportsFiles: boolean,

	/**
	 * Link creation information
	 */
	links: LinkConfig[],

	/**
	 * Method to route to the entity
	 */
	goto: (id:EntityID)=>void,

	/**
	 * Module name this entity belongs to
	 */
	module: string
	/**
	 * Module package name this entity belongs to
	 */
	package: string
	/**
	 * options if not provided the default is:
	 * [
	 * 	{value: "", name: ""},
	 * 	{value: 10, name: t("Read")},
	 * 	{value: 20, name: t("Create")},
	 * 	{value: 30, name: t("Write")},
	 * 	{value: 40, name: t("Delete")},
	 * 	{value: 50, name: t("Manage")}
	 * ]
	 */

	permissions?: any[]

	/**
	 * translated title for the entity
	 */
	title: string,

	/**
	 * Available JMAP filters
	 */
	filters: Record<string, EntityFilter>,

	/**
	 * Relation definitions
	 */
	relations: Record<string, EntityRelation>
}

export interface LinkConfig extends EntityLink {
	title: string,
	entity: string,
}




class Entities {
	private entities: Record<string, Entity> = {};
	private registered: Record<string, EntityConfig & {package:string, module:string}> = {};

	/**
	 * Populate some entity properties with server info.
	 *
	 * Called in mainlayout after authentication and loading of custom fields and modules.
	 */
	init() {


		for(let lcName in this.registered) {

			const entity = this.registered[lcName] as unknown as Entity;

			const module = modules.get(entity.package, entity.module);

			if (!entity.title) {
				entity.title = t(entity.name);
			}

			// The server only sends the modules the user has access to. The entities of the other modules are kept,
			// because modules like finance use the Contact store without access to the address book.
			// getAvailable() leaves them out.
			const serverInfo = module?.entities[entity.name];

			if (serverInfo) {
				if (!entity.supportsCustomFields) {
					entity.supportsCustomFields = serverInfo.supportsCustomFields;

					//@ts-ignore Deprecated prop used in extjs
					entity.customFields = entity.supportsCustomFields;
				}
				entity.supportsFiles = serverInfo.supportsFiles;

				entity.isAclOwner = serverInfo.isAclOwner;
				entity.defaultAcl = serverInfo.defaultAcl;
			}

			entity.filters = entity.filters ?? {
				text: {
					type: "string",
					multiple: false,
					title: t("Query")
				}
			};

			if (entity.supportsCustomFields) {
				this.applyCustomFieldFilters(entity);
			}

			entity.filters = this.normalizeFilters(entity.filters)
			entity.links = this.normalizeLinks(entity)
			entity.relations = entity.relations || {};
			entity.relations = {...entity.relations, ...customFields.getRelations(entity.name)};

			if(!entity.goto) {
				entity.goto = (entityId:EntityID) =>  router.goto(entity.name.toLowerCase() + "/" + entityId)
			}

			this.entities[entity.name.toLowerCase()] = entity;
		}

	}

	private normalizeLinks(entity:Entity) {

		if(!entity.links) {
			entity.links = [];
		}
		return entity.links.map(l => {
			l.entity = entity.name;

			if (!l.title) {
				l.title = entity.title;
			}
			if (!l.iconCls) {
				l.iconCls = "entity " + l.entity;
			}
			return l;
		});
	}

	private normalizeFilters(filters:Record<string, EntityFilter>) {
		const normalized: Record<string, EntityFilter> = {};
		for(const name in filters) {
			const key = name.toLowerCase();
			const item = filters[name];
			item.name = name;
			if(item.wildcards === undefined) {
				item.wildcards = item.type == "string" && key != 'text';
			}
			normalized[key] = item;
		}
		return normalized;
	}


	private applyCustomFieldFilters(entity:Entity) {

		const customFieldFilters = customFields.getFilters(entity.name)

		for(const name in customFieldFilters) {
			if(name in entity.filters) {
				console.warn("Custom field name " + name + " can't be filtered as the name conflicts with an existing filter for entity " + entity.name);
				continue;
			}
			entity.filters[name] = customFieldFilters[name];
		}

	}

	public findRelation(entity:Entity, path:string) : EntityRelation | undefined {

		let parts = path.split("."), last = parts.pop(), current = entity.relations as any;

		parts.forEach(function(p) {
			if(!current[p]) {
				current[p] = {};
			}

			current = current[p];
		});

		if(!last || !current[last]) {
			return undefined;
		}
		current[last].path = parts.length > 0 ? parts.join('.') + "." : "";
		return current[last];
	}


	public get(name: string) : Entity {
		const e=  this.entities[name.toLowerCase()];
		if(!e) {
			debugger;
			throw ` Entity '${name}' not found!`;
		}
		return e;
	}

	public exists(name: string) {
		return !!this.entities[name.toLowerCase()];
	}

	public getAvailable() : Entity[] {
		const e = [];
		for (let name in this.entities) {
			if (modules.isAvailable(this.entities[name].package, this.entities[name].module)) {
				e.push(this.entities[name]);
			}
		}

		return e;
	}

	public getAll() : Entity[] {
		return Object.values(this.entities);
	}

	register(entityCfg:EntityConfig & {package:string, module:string}) {
		this.registered[entityCfg.name.toLowerCase()] = entityCfg;
	}


	/**
	 * Get link configurations as defined in Module.js with go.Modules.register();
	 */
	getLinkConfigs() : LinkConfig[] {
		const linkConfigs:LinkConfig[] = [];

		this.getAvailable().forEach(function (m) {
			linkConfigs.push(...m.links);
		});

		linkConfigs.sort(function (a, b) {
			return a.title.localeCompare(b.title);
		});

		return linkConfigs;
	}


	/**
	 * Get link configurations without the entities that are left out of the search in the system settings
	 */
	getSearchLinkConfigs() : LinkConfig[] {
		const excluded: string[] = modules.get("core", "core")?.settings.searchExcludedEntities ?? [];
		return this.getLinkConfigs().filter(cfg => !excluded.includes(cfg.entity));
	}


	getLinkConfig(entity: string, filter?: string) {

		const all = this.getLinkConfigs();

		const linkConfig = all.find(function (cfg) {

			if (entity != cfg.entity) {
				return false;
			}

			if (filter != cfg.filter) {
				return false;
			}

			return true;
		});

		return linkConfig;
	}
}

export const entities = new Entities();