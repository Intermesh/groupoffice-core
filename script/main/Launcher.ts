import {ArrayUtil, btn, comp, Component, Menu, TextField, textfield, router, browser} from "@intermesh/goui";
import {client} from "../jmap/index.js";
import {main} from "./Main.js";

export class Launcher extends Menu {
	private searchFld;
	private allButtons: Component[];
	private modulesContainer;
	private searchTexts: Record<string, string> = {};
	private badges: Record<string, number|undefined> = {};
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

		this.allButtons = this.createButtons();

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
			// Modules may add panels after the launcher was created, like the bookmarks that behave as a module
			if(this.allButtons.length != main.getPanels().length) {
				this.allButtons = this.createButtons();
			}

			this.searchFld.value = "";
			this.modulesContainer.items.replace(...this.allButtons);

			if(!browser.isMobile()) {
				this.searchFld.focus();
			}
		})

	}

	/**
	 * A button for every panel, sorted on title
	 */
	private createButtons(): Component[] {
		const buttons = ArrayUtil.multiSort(main.getPanels(), [{property:"title"}]).map(m => {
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
						if(m.url) {
							window.open(m.url, "_blank", "noopener");
						} else {
							router.goto(m.id);
						}
					}
				}),
				comp({cls: "goui-badge", hidden:true, itemId: "badge"})
			)
		});

		buttons.forEach(b => this.applyBadge(b));

		return buttons;
	}

	private applyBadge(cmp: Component) {
		const count = this.badges[cmp.itemId], badge = cmp.findChild("badge")!;

		badge.hidden = !count;
		badge.text = count ? count.toString() : "";
	}

	/**
	 * Set the badge of a module. Kept for a module that isn't in the launcher yet.
	 */
	public setBadge(panelId:string, count:number|undefined) {
		this.badges[panelId] = count;

		const cmp = this.allButtons.find(b => {
			return b.itemId == panelId;
		})

		if(cmp) {
			this.applyBadge(cmp);
		}
	}
}