import {btn, Button, CardContainer, CardMenu, cardmenu, comp, Component, t, tbar, ToolbarItems} from "@intermesh/goui";

/**
 * Layout of the user and system settings windows: a menu with the pages and the active page with a toolbar below it.
 *
 * On small devices the menu and the page don't fit next to each other. Then it shows the menu first, a tap on a menu
 * item opens the page and the back button above the page returns to the menu, like the settings of a phone.
 */
export class SettingsLayout extends Component {

	private readonly menu: CardMenu;
	private readonly page: Component;
	private readonly pageTitle: Component;

	/**
	 * @param cards The card container with the settings pages
	 * @param toolbarItems Items for the toolbar below the pages, like the save button
	 */
	constructor(private readonly cards: CardContainer, ...toolbarItems: ToolbarItems[]) {
		super();

		this.flex = 1;
		this.cls = "hbox border-top mobile-cards";

		this.items.add(
			this.menu = cardmenu({
				tagName: "aside",
				cls: "bg-high scroll active",
				width: 300
			}),
			this.page = comp({flex: 1, cls: "vbox"},
				tbar({cls: "for-small-device border-bottom"},
					btn({
						icon: "arrow_back",
						title: t("Back"),
						handler: () => this.showMenu()
					}),
					this.pageTitle = comp({tagName: "h3"})
				),
				cards,
				tbar({cls: "border-top"}, ...toolbarItems)
			)
		);

		// The menu sets the active card itself. Only a tap on a menu item opens the page, not activating the first page
		// when the window loads.
		this.menu.el.addEventListener("click", e => {
			if ((e.target as HTMLElement).closest("button")) {
				this.showPage();
			}
		});

		cards.on("cardchange", () => this.updatePageTitle());
	}

	/**
	 * Show the active page instead of the menu on small devices. On larger devices both are always visible.
	 */
	public showPage() {
		this.menu.el.classList.remove("active");
		this.page.el.classList.add("active");
		this.updatePageTitle();
	}

	/**
	 * Show the menu instead of the active page on small devices
	 */
	public showMenu() {
		this.page.el.classList.remove("active");
		this.menu.el.classList.add("active");
	}

	private updatePageTitle() {
		// The card menu moves the title of a page to its menu button
		const active = this.cards.activeItemComponent,
			menuBtn = active?.itemId ? this.menu.findItem(active.itemId) as Button | undefined : undefined;

		this.pageTitle.text = menuBtn?.text ?? "";
	}
}
