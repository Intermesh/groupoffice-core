import {btn, Component, ComponentEventMap, h3, searchbtn, t, tbar} from "@intermesh/goui";
import {PdfTemplateTable} from "./PdfTemplateTable";

export class PdfTemplatePanel extends Component {

	private module: {name: string, package: string};
	private tbl: PdfTemplateTable;
	private key: string|undefined;
	private titleCmp;

	constructor(module: {name: string, package: string}, ) {
		super();
		this.module = module;

		this.tbl = new PdfTemplateTable(module);

		this.titleCmp =  h3();

		this.items.add(tbar({},
			this.titleCmp,
			"->", searchbtn(), btn({
				icon: "add",
				cls: "primary",
				text: t("Add"),
				handler: () => {
					const dlg = new go.pdftemplate.TemplateDialog();
					dlg.setValues({module: this.module, key: this.key});
					dlg.show();

				}
			})),
			this.tbl
		);
	}

	public setKey(key: string): void {
		this.key = key;
		this.tbl.store.setFilter("key", {key: key}).load();
	}

	set title(title: string) {
		this.titleCmp.text = title;
	}

	get title() {
		return this.titleCmp.text;
	}
}