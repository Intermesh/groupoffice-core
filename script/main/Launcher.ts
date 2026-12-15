import {ArrayUtil, btn, comp, Menu, TextField, textfield, router, browser} from "@intermesh/goui";
import {client} from "../jmap/index.js";
import {main} from "./Main.js";

export class Launcher extends Menu {
	private searchFld;
	private allButtons;
	private modulesContainer;
	private searchTexts: Record<string, string> = {};
	constructor() {
		super();

		this.cls = "launcher";
		this.hidden = true;
		this.removeOnClose = false;

		this.el.addEventListener("click", ev => {
			// Clicking in the search field, or its clear button, must keep the launcher open
			if(this.searchFld.el.contains(ev.target as Node)) {
				return;
			}
			this.hide();
		})

		this.allButtons = ArrayUtil.multiSort(main.getPanels(), [{property:"title"}]).map(m => {
			this.searchTexts[m.id] = (m.id.replace("-", "") + " " + m.title).toLowerCase();
			return comp({
					itemId: m.id,
					cls: "launcher-item"
				},
				btn({
					// A cls of the panel replaces the module icon. An inline background would override the class.
					...(m.cls ? {cls: m.cls} : {
						style: {
							backgroundImage: `url(${client.downloadUrl("core/moduleIcon/" + (m.package ?? "legacy") + "/" + m.module)})`
						}
					}),
					itemId: "btn",

					text: m.title,
					handler: () => {
						router.goto(m.id);
					}
				}),
				comp({cls: "goui-badge", hidden:true, itemId: "badge"})
			)
		})

		this.items.add(
			this.searchFld = textfield({
				cls: "launcher-search-field",
				flex: 1,
				icon: "search",
				buttons: [
					btn({
						icon: "clear",
						handler: btn => {
							const tf = btn.findAncestorByType(TextField)!
							tf.reset()
							tf.focus();
						}
					})]
			})
				.on("render", ({target})=> {
					target.input.addEventListener("focus", ev => {
						ev.stopPropagation();
					})

					target.input.on("keydown", e => {
						if(e.key == "Enter") {
							const first = this.modulesContainer.items.first();
							if(first)
								first.items.get(0)!.el.click();
						}
					})
				})
				.on("input", ({value}) => {
					if(value) {
						this.modulesContainer.items.replace(...this.allButtons.filter((b) => {
							// Match the text anywhere in the module name or title, like the old start menu
							return this.searchTexts[b.itemId].includes(value.toLowerCase());
						}));
					} else {
						this.modulesContainer.items.replace(...this.allButtons);
					}
				}, {buffer: 300})
			,
			this.modulesContainer = comp({cls: "modules-container"})

		)

		this.on("show", () => {
			this.searchFld.value = "";
			this.modulesContainer.items.replace(...this.allButtons);

			if(!browser.isMobile()) {
				this.searchFld.focus();
			}
		})

	}

	/**
	 * Set the badge of a module. Ignored when the module isn't in the launcher.
	 */
	public setBadge(panelId:string, count:number|undefined) {
		const cmp = this.allButtons.find(b => {
			return b.itemId == panelId;
		})

		if(!cmp) {
			return;
		}

		const badge = cmp.findChild("badge")!;

		badge.hidden = !count;
		badge.text = count ? count?.toString() : "";
	}
}