import {client, jmapds} from "../jmap/index.js";
import {groupDS, principalDS} from "../auth/index.js";
import {Field, SelectOption} from "./CustomFields.js";
import {
	AutocompleteChips,
	autocompletechips, AutocompleteField,
	boolcolumn, browser,
	btn,
	checkbox,
	column,
	combobox,
	ComboBox,
	comp,
	Component,
	Config, containerfield, datasourcestore,
	datecolumn,
	datefield,
	datetimecolumn,
	datetimefield,
	displaycheckboxfield,
	displaydatefield,
	displayfield,
	Field as FormField,
	Format, h4,
	htmlfield, MapField, mapfield, Notifier,
	numbercolumn,
	numberfield,
	p,
	select,
	store,
	t,
	table,
	TableColumn,
	TableColumnConfig,
	textarea,
	textfield,
	TextField
} from "@intermesh/goui";
import {principalcombo} from "../components/index";
import DOMPurify from "dompurify";
import {groupcombo} from "../components/GroupCombo";
import {treeselect} from "./TreeSelectField";


/**
 * TODO:
 *
 *
 * MultiContact
 * Contact allow new
 */

export abstract class AbstractCustomField {
	constructor(protected readonly field: Field) {
	}

	public createFormField() : Component|undefined {
		return undefined;
	}

	public createDetailField() : Component|undefined {
		return displayfield(this.getDetailFieldConfig());
	}

	protected getDetailFieldConfig() : Config<FormField> {
		return {
			name: this.field.databaseName,
			hidden:true,
			label: this.field.name
		};

	}

	protected getFormFieldConfig() :any  {
		const cfg:Config<FormField> = {
			name: this.field.databaseName,
			hint: this.field.hint,
			required: this.field.required,
			label: this.field.name,
			value: this.field.default,
			hidden: this.field.conditionallyHidden
		};


		if(this.field.prefix) {
			cfg.label +=  ' (' + this.field.prefix + ')';
		}

		if(this.field.options.validationRegex) {
			cfg.listeners = {
				validate: ({target}) => {
					const rgx = new RegExp(this.field.options.validationRegex!, this.field.options.validationModifiers || undefined);
					if(!target.value || !(target.value as string).match(rgx)) {
						target.setInvalid(t("Invalid input"))
					}
				}
			}
		}

		return cfg;
	}

	public createTableColumn() : TableColumn|undefined {
		return column(this.getColumnConfig());
	}

	protected getColumnConfig() : TableColumnConfig {
		return {
			id: "customFields/" + this.field.databaseName,
			header: this.field.name,
			hidden: this.field.hiddenInGrid,
			resizable: true,
			sortable: true
		}
	}
}

export class TextCustomField extends AbstractCustomField {
	public createFormField() : Component|undefined {
		return textfield(this.getFormFieldConfig())
	}
}

export class TemplateCustomField extends AbstractCustomField {
}

export class NotesCustomField extends AbstractCustomField {
	createFormField() {
		return p({html: this.field.options.formNotes});
	}

	createDetailField() {
		return p({html: this.field.options.detailNotes});
	}

	createTableColumn() {
		return  undefined;
	}
}

export class DateCustomField extends AbstractCustomField {
	createTableColumn() {
		return datecolumn(this.getColumnConfig());
	}

	public createFormField() {
		return datefield(this.getFormFieldConfig())
	}

	createDetailField() {
		return displaydatefield({...this.getDetailFieldConfig(), icon: undefined});
	}
}

export class DateTimeCustomField extends AbstractCustomField {
	createTableColumn() {
		return datetimecolumn(this.getColumnConfig());
	}

	public createFormField() {
		return datetimefield(this.getFormFieldConfig())
	}

	createDetailField() {
		return displaydatefield({withTime: true,icon: undefined, ...this.getDetailFieldConfig()});
	}
}

export class YesNoCustomField extends AbstractCustomField {
	createTableColumn() {
		return boolcolumn(this.getColumnConfig());
	}

	public createFormField() {
		return select({
			...this.getFormFieldConfig(),
			options: [
				{value: null, name: ""},
				{value: 0, name: t("No")},
				{value: 1, name: t("Yes")}
			]
		});
	}

	createDetailField() {
		return displayfield({
			...this.getDetailFieldConfig(),
			renderer: (v: string) => {
				return v === null || v === undefined ? "" : v ? t("Yes") : t("No");
			}
		})
	}
}

export class CheckboxCustomField extends AbstractCustomField {
	createTableColumn() {
		return boolcolumn(this.getColumnConfig());
	}

	public createFormField() {
		return checkbox(this.getFormFieldConfig())
	}

	createDetailField() {
		return displaycheckboxfield(this.getDetailFieldConfig());
	}
}

export class SelectCustomField extends AbstractCustomField {

	protected findSelectOption(optionId: number, options: SelectOption[], path: string = ""): (SelectOption & {
		path: string
	}) | undefined {
		if (!optionId) {
			return undefined;
		}

		let o;
		for (let i = 0, l = options.length; i < l; i++) {
			o = options[i];
			if (o.id == optionId) {

				if (path != "") {
					path += " > ";
				}
				path += o.text;

				return Object.assign(o, {path});
			}

			if (o.children) {
				const nested = this.findSelectOption(optionId, o.children, path == "" ? o.text : path + " > " + o.text);
				if (nested) {
					return nested;
				}
			}
		}

		return undefined;
	}

	createTableColumn() {
		return column({
			...this.getColumnConfig(),
			width: 100,
			renderer: (columnValue: any, record: any, td: HTMLTableCellElement) => {
				const o = this.findSelectOption(columnValue, this.field.dataType.options!);
				if (!o) {
					return "";
				}

				const styleEl = o.renderMode == "cell" ? td : td.parentElement as HTMLTableRowElement;

				if (o.foregroundColor) {
					styleEl.style.color = "#" + o.foregroundColor;
				}

				if (o.backgroundColor) {
					styleEl.style.backgroundColor = "#" + o.backgroundColor;
				}

				return o.path;
			}
		})
	}

	createFormField() {
		return treeselect(
			{
				...this.getFormFieldConfig(),
				options: this.field.dataType.options!
			}
		);
	}

	createDetailField() {
		return displayfield({
			...this.getDetailFieldConfig(),
			renderer: v => {
				const o = this.findSelectOption(v, this.field.dataType.options!);
				return o?.path ?? "";
			}
		})
	}
}

export class MultiSelectCustomField extends SelectCustomField {

	private renderer = (columnValue: any) => {
		if (!columnValue) {
			return "";
		}

		return columnValue.map((id: number) => this.findSelectOption(id, this.field.dataType.options!)?.text).join(", ")

	}
	createTableColumn() {
		return column(
			{
				...this.getColumnConfig(),
				width: 100,
				renderer: this.renderer
			}

		)
	}

	createDetailField() {
		return displayfield({
			...this.getDetailFieldConfig(),
			renderer: this.renderer
		})
	}

	createFormField(): any {

		return autocompletechips({
			...this.getFormFieldConfig(),

			chipRenderer: (chip, value) => {
				chip.text = this.findSelectOption(value, this.field.dataType.options!)?.text ?? "?";
			},
			pickerRecordToValue (field, record) : any {
				return record.id;
			},

			list: table({
				headers: false,
				store: store({
					data: this.field.dataType.options
				}),
				columns: [
					column({
						id: "text"
					})
				]
			})
		});
	}
}

export class UserCustomField extends AbstractCustomField {

	private renderer = async (columnValue: any) => {
		if (!columnValue) {
			return "";
		}
		const u = await principalDS.single(columnValue);
		return u ? u.name : "";
	}


	createTableColumn() {
		return column({
			...this.getColumnConfig(),
			width: 100,
			renderer: this.renderer
		})
	}

	createDetailField() {
		return displayfield({
			...this.getDetailFieldConfig(),
			renderer: this.renderer
		});
	}

	createFormField(): FormField {
		return principalcombo({...this.getFormFieldConfig(), storeConfig: {filters: {default: {isEmployee: true}}}});
	}
}

export class NumberCustomField extends AbstractCustomField {
	createTableColumn() {
		return numbercolumn({...this.getColumnConfig(),decimals: this.field.options.decimals});
	}

	public createFormField() {
		return numberfield({...this.getFormFieldConfig(), decimals: this.field.options.decimals});
	}

	createDetailField() {
		return displayfield({
			...this.getDetailFieldConfig(),
			renderer: v => Format.number(v, this.field.options.decimals)
		});
	}
}

export class FunctionCustomField extends AbstractCustomField {
	createTableColumn() {
		return numbercolumn({...this.getColumnConfig(), decimals: this.field.options.decimals})
	}

	public createFormField() {
		return numberfield({...this.getFormFieldConfig(), readOnly: true,decimals: this.field.options.decimals});
	}

	createDetailField() {
		return displayfield({
			...this.getDetailFieldConfig(),
			renderer: v => v > 0 ? Format.number(v, this.field.options.decimals) : ""
		});
	}
}

export class GroupCustomField extends AbstractCustomField {

	private renderer = async (columnValue: any) => {
		if (!columnValue) {
			return "";
		}
		const u = await groupDS.single(columnValue);
		return u ? u.name : "";
	}
	createTableColumn() {
		return column({
			...this.getColumnConfig(),
			width: 100,
			renderer: this.renderer
		})

	}

	createFormField(): FormField {
		return groupcombo(this.getFormFieldConfig());
	}

	createDetailField() {
		return displayfield({
			...this.getDetailFieldConfig(),
			renderer: this.renderer
		});
	}
}

export class HtmlCustomField extends AbstractCustomField {
	protected getColumnConfig() {
		return {...super.getColumnConfig(), renderer: (v: string | undefined) => v ? v.stripTags() : ""};
	}

	public createFormField() {
		const cfg = this.getFormFieldConfig();
		cfg.value = HtmlCustomField.sanitize(cfg.value);
		cfg.listeners = {
			...cfg.listeners,
			// The editor shows the value as HTML in the page, so event handlers in it would run
			beforesetvalue: (ev: {value: any}) => {
				ev.value = HtmlCustomField.sanitize(ev.value);
			}
		};
		return htmlfield(cfg);
	}

	/**
	 * Remove scripts from a value to edit.
	 *
	 * The value is saved again, also when only another field of the field set was changed. So keep what is harmless but
	 * removed by default: the target of links, links like file: and a <style> at the start. javascript: and data: links
	 * are still removed.
	 */
	private static sanitize(v: any) {
		return typeof v === "string"
			? DOMPurify.sanitize(v, {ADD_ATTR: ["target"], ALLOW_UNKNOWN_PROTOCOLS: true, FORCE_BODY: true})
			: v;
	}

	createDetailField() {
		return displayfield({
			...this.getDetailFieldConfig(),
			htmlEncode: false,
			// Values stored before they were sanitized on save may contain scripts
			renderer: (v: string | undefined) => v ? DOMPurify.sanitize(v) : ""
		})
	}
}

export class TextAreaCustomField extends AbstractCustomField {
	protected getColumnConfig() {
		return {...super.getColumnConfig(), renderer: (v: string | undefined) => v ? v.replace(/\n/g, " ") : ""};
	}

	public createFormField() {
		return textarea(this.getFormFieldConfig());
	}
}

export class ProjectCustomField extends AbstractCustomField {

	private renderer = async (columnValue: any) => {
		if (!columnValue) {
			return "";
		}
		const u = await jmapds("Project").single(columnValue);
		return u ? comp({tagName: "a", text: u.name, attr: {href: `#project/${columnValue}`}}) : "";
	}

	createTableColumn() {
		return column({
			...this.getColumnConfig(),
			width: 100,
			renderer: this.renderer
		})
	}

	createDetailField() {
		return displayfield({
			...this.getDetailFieldConfig(),
			renderer: this.renderer
		});
	}

	createFormField(): FormField {
		return combobox({
			...this.getFormFieldConfig(),
			dataSource: jmapds("Project"),
			filterName: "text",
			buttons: [btn({
				icon: "clear",
				handler: (button) => {
					button.findAncestorByType(ComboBox)!.value = null;
				}
			})]
		})
	}
}

export class ContactCustomField extends AbstractCustomField {

	private renderer = async (columnValue: any) => {
		if (!columnValue) {
			return "";
		}
		const u = await jmapds("Contact").single(columnValue);
		return u ? comp({tagName: "a", text: u.name, attr: {href: `#contact/${columnValue}`}}) : "";
	}
	createTableColumn() {
		return column({
			...this.getColumnConfig(),
			width: 100,
			renderer: this.renderer
		})
	}

	createDetailField() {
		return displayfield({
			...this.getDetailFieldConfig(),
			renderer: this.renderer
		});
	}

	createFormField(): FormField {

		const filter:any = {isOrganization: this.field.options.isOrganization};

		if(this.field.options.addressBookId?.length) {
			filter.addressBookId = this.field.options.addressBookId;
		}

		return combobox({
			...this.getFormFieldConfig(),
			dataSource: jmapds("Contact"),
			filterName: "text",
			buttons: [btn({
				icon: "clear",
				handler: (button) => {
					button.findAncestorByType(ComboBox)!.value = null;
				}
			})],
			storeConfig: {
				filters: {
					default: filter
				}
			}
		})
	}
}


export class MultiContactCustomField extends AbstractCustomField {

	private renderer = async (columnValue: any) => {

		const response = await jmapds("Contact").get(columnValue);
		return comp({cls:"comma-list"}, ...response.list.map(c => comp({tagName: "a", text: c.name, attr: {href: `#contact/${c.id}`}})));
	}
	createTableColumn() {
		return column({
			...this.getColumnConfig(),
			width: 100,
			renderer: this.renderer
		})
	}

	createDetailField() {
		return displayfield({
			...this.getDetailFieldConfig(),
			renderer: this.renderer
		});
	}

	createFormField(): FormField {

		const filter:any = {isOrganization: this.field.options.isOrganization};

		if(this.field.options.addressBookId?.length) {
			filter.addressBookId = this.field.options.addressBookId;
		}

		const store =datasourcestore({
			dataSource:  jmapds("Contact"),
			filters: {default: filter}
		});

		return autocompletechips({
			...this.getFormFieldConfig(),

			chipRenderer: async (chip, value) => {
				chip.text = (await jmapds("Contact").single(value)).name;
			},
			pickerRecordToValue (field, record) : any {
				return record.id;
			},

			listeners: {
				autocomplete: ({input}) => {
					store.setFilter("search", {text: input});
					void store.load();
				}
			},


			buttons: [btn({
				icon: "clear",
				handler: (button) => {
					button.findAncestorByType(AutocompleteChips)!.value = [];
				}
			})],

			list: table({
				headers: false,
				store: store,
				columns: [
					column({
						id: "name"
					})
				]
			})
		});
	}


}



export class FileCustomField extends AbstractCustomField {

	//GO.files.launchFile({path: \''+  go.util.addSlashes(value) + '\'})

	private renderer = (columnValue: any) => {
		if (!columnValue) {
			return "";
		}

		return comp({
			tagName: "a",
			text: columnValue,
			listeners: {
				render: ({target}) => {
					target.el.addEventListener("click", () => {
						GO.files.launchFile({
							path: columnValue
						})
					});
				}
			}
		});
	}
	createTableColumn() {
		return column({
			...this.getColumnConfig(),
			width: 100,
			renderer: this.renderer
		})
	}

	createDetailField() {
		return displayfield({
			...this.getDetailFieldConfig(),
			renderer: this.renderer
		});
	}

	createFormField(): FormField {

		const filter:any = {isOrganization: this.field.options.isOrganization};

		if(this.field.options.addressBookId?.length) {
			filter.addressBookId = this.field.options.addressBookId;
		}

		return textfield({
			...this.getFormFieldConfig(),

			buttons: [btn({
				icon: "clear",
				handler: (button) => {
					button.findAncestorByType(ComboBox)!.value = null;
				}
			}),
				btn({
					icon: "folder",
					handler: (button) => {

						const field = button.findAncestorByType(TextField)!

						GO.files.createSelectFileBrowser();

						GO.selectFileBrowser.setFileClickHandler((r:any) => {
							if(r){
								field.value = r.data.path;
							}else
							{
								field.value = GO.selectFileBrowser.path;
							}

							GO.selectFileBrowserWindow.hide();
						}, this);


						GO.selectFileBrowser.setRootID(0, 0);
						GO.selectFileBrowserWindow.show();
					}
				})
			]

		})
	}
}

export class AttachmentsCustomField extends AbstractCustomField {

	createDetailField(): Component | undefined {
		return mapfield({...this.getDetailFieldConfig(),

			buildField: (v: any) => {

				return containerfield({flex:'1 0 100%',cls: 'flow'},
					btn({
						icon: "description",
						text: v.name,
						flex:'1',
						style:{textAlign:'left'},
						handler() {
							client.downloadBlobId(v.blobId, v.title).catch((error) => {
								Notifier.error(error);
							})
						}
					})
				);
			}
		});
	}

	createFormField() {
		const config = this.getFormFieldConfig();
		const attsFld  = mapfield({...config,

				buildField: (v: any) => {

					return containerfield({flex:'1 0 100%',cls: 'flow'},
						textfield({hidden:true,name:'name'}),
						textfield({hidden:true,name:'blobId'}),
						btn({
							icon: "description",
							text: v.name,
							flex:'1',
							style:{textAlign:'left'},
							handler() {
								client.downloadBlobId(v.blobId, v.title).catch((error) => {
									Notifier.error(error);
								})
							}
						}),

						btn({icon: "delete", width:50, handler(btn) {btn.parent!.remove();}})
					);
				}
			});

		return comp({},
			h4(config.label),
			attsFld,
			btn({
				icon:'attach_file',
				text: t("Attach file"),
				handler: _ => this.attachFile(attsFld) }
			)
		)
	}

	private attachFile(attsFld: MapField) {
		browser.pickLocalFiles(true).then(files => {
			attsFld.mask();
			client.uploadMultiple(files).then(blobs => {
				for(const r of blobs)
					attsFld.add({blobId:r.id, name: r.name}, );
			}).finally(() => {
				attsFld.unmask();
			});
		});
	}
}