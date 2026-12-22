import {EntityID, TableColumn} from "@intermesh/goui";
import {JmapDataSource} from "../jmap/index.js";
import {AclItemEntity, AclOwnerEntity} from "../auth/index.js";
import {CustomFieldType} from "./type/index.js";
import {EntityFilter} from "../Modules.js";
import {EntityRelation} from "../Entities.js";
// Only the type: FieldSetDialog imports this file, and a FormWindow can't be loaded before the components
import type {FieldSetDialog} from "./FieldSetDialog.js";


export interface FieldSet extends AclOwnerEntity {
	/**
	 * Limits the entities that the field set is shown for, like {isOrganization: true, addressBookId: [1, 2]} for
	 * contacts. The module of the entity applies it.
	 */
	filter?: Record<string, any>
	name: string
	description?:string
	entity: string
	isTab: boolean,
	collapseIfEmpty: boolean,
	parentFieldSetId: EntityID|undefined,
	columns: number,
	sortOrder: number,
	aclId: number
}

export type SelectOption = {
	id: number
	text:string
	children:SelectOption[],
	renderMode: "cell" | "row"
	foregroundColor: string
	backgroundColor: string
	parents?: SelectOption[]
}

export interface CustomField extends AclItemEntity {
	fieldSetId: string
	name: string
	default:any
	conditionallyHidden: boolean,
	conditionallyRequired: boolean,
	relatedFieldCondition?:string,
	databaseName: string
	type: string,
	hiddenInGrid: boolean,
	required: boolean,
	hint?: string,
	sortOrder: number,
	options: {
		validationRegex?:string
		validationModifiers?:string
		maxLength?:string
		[key:string]: any
	},
	prefix?:string,
	suffix?:string
	dataType: {
		options?: SelectOption[]
	}
}
export const fieldSetDS = new JmapDataSource<FieldSet>("FieldSet");
export const fieldDS = new JmapDataSource<CustomField>("Field");


class CustomFields {
	private fieldSets: Record<string, FieldSet[]> = {};
	private fields: Record<string, CustomField[]> = {};


	public async init() {
		return Promise.all([
			fieldSetDS.get().then(fs => {
				fs.list.forEach(fs => {
					if (!this.fieldSets[fs.entity])
						this.fieldSets[fs.entity] = [];

					this.fieldSets[fs.entity].push(fs);
				})
			}),

			fieldDS.get().then(f => {
				f.list.forEach(f => {
					if (!this.fields[f.fieldSetId])
						this.fields[f.fieldSetId] = [];

					this.fields[f.fieldSetId].push(f);
				})
			})
		])
	}

	getEntityFields(entity: string) {
		const f: CustomField[] = [];

		if (!this.fieldSets[entity]) {
			return f;
		}

		this.fieldSets[entity].forEach(fs => {
			if (this.fields[fs.id]) {
				f.push(...this.fields[fs.id]);
			}
		})

		return f;
	}

	getFieldSets(entity: string) {
		return this.fieldSets[entity] ?? [];
	}

	getFieldSetFields(fieldSet: FieldSet) {
		return this.fields[fieldSet.id] ?? [];
	}

	private fieldSetDialogs: Record<string, new () => FieldSetDialog> = {};

	/**
	 * Register the dialog that edits the field sets of an entity, to add options to it. For example, a field set of
	 * contacts can be limited to organizations.
	 *
	 * @param entity The entity name, like "Contact"
	 * @param dialog A class that extends {@link FieldSetDialog}
	 */
	public registerFieldSetDialog(entity: string, dialog: new () => FieldSetDialog) {
		this.fieldSetDialogs[entity] = dialog;
	}

	/**
	 * Create the dialog that edits a field set of an entity
	 *
	 * @param entity The entity name, like "Contact"
	 */
	public createFieldSetDialog(entity: string): FieldSetDialog {
		return new (this.fieldSetDialogs[entity] ?? this.defaultFieldSetDialog!)();
	}

	/**
	 * The dialog for entities without their own. FieldSetDialog sets it when it loads.
	 */
	public defaultFieldSetDialog?: new () => FieldSetDialog;

	private types: Record<string, CustomFieldType> = {}

	/**
	 * Register a custom field type
	 *
	 * @param cf
	 */
	public registerType(cf: CustomFieldType) {
		this.types[cf.name] = cf;
	}

	/**
	 * Get all registered custom field types
	 */
	public getTypes() {
		return Object.keys(this.types);
	}


	/**
	 * Get a custom field type by name
	 * @param type
	 */
	public getType(type: string) {

		return this.types[type]
			? this.types[type]
			: this.types["Text"]
	}

	public getTableColumns(entity: string): TableColumn[] {
		return this.getEntityFields(entity).map(f => {
			return this.getType(f.type).createTableColumn(f);
		}).filter(c => c !== undefined);
	}

	getFilters(entity: string) : Record<string, EntityFilter> {
		const defs:Record<string, EntityFilter> = {};

		this.getEntityFields(entity).forEach((field) => {
			const type = this.getType(field.type);
			const def = type.getFilter(field);
			if(def && field.databaseName) {
				defs[field.databaseName.toLowerCase()] = def as EntityFilter;
			}

		});
		return defs;
	}


		/**
		 * Get filter definitions for tbsearch and user filter dialogs
		 *
		 */
		getRelations(entity:string) : Record<string, EntityRelation>  {
			const relations = {};

			this.getEntityFields(entity).forEach((field) => {
				const type = this.getType(field.type);
				if(!type) {
					console.error("Custom field type " + field.type + " not found");
					return;
				}
				Ext.apply(relations,  type.getRelations(field));

			});
			return relations;
		}

}

export const customFields = new CustomFields();