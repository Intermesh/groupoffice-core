import {btn, Button, Component, Config, t} from "@intermesh/goui";

/**
 * Lets the west panel of a container slide over the rest of it, like the west panel of {@link MainThreeColumnPanel}
 *
 * Where there is room for the panel next to the rest, it shows there and the buttons of {@link openButton()} and
 * {@link closeButton()} are hidden. A tap next to the open panel closes it too.
 *
 * ```
 * const slideOut = new SlideOutWest(this);
 * this.items.add(
 * 	slideOut.west = comp({width: 300}, tbar({cls: slideOut.deviceCls}, "->", slideOut.closeButton()), ...),
 * 	comp({flex: 1}, tbar({}, slideOut.openButton()), ...)
 * );
 * ```
 */
export class SlideOutWest {

	private _west?: Component;

	/**
	 * Class that shows a component only on screens where the panel slides, like a toolbar with the close button
	 */
	public readonly deviceCls: string;

	/**
	 * @param container The component with the west panel and the rest
	 * @param medium Slide on screens up to the medium breakpoint, like the panels of a module. Otherwise only on small
	 *   devices, for a container that has room for its panel on larger screens, like a window.
	 */
	constructor(private readonly container: Component, medium = false) {
		this.deviceCls = medium ? "for-medium-device" : "for-small-device";

		container.el.classList.add(medium ? "main-3-col" : "slide-out-west");

		container.el.addEventListener("pointerdown", e => {
			if (this.isOverlay() && !this.west.el.contains(e.target as Node)) {
				this.close();
			}
		});
	}

	/**
	 * The panel that slides. It must be a child of the container.
	 */
	public set west(west: Component) {
		this._west = west;
		west.el.classList.add("west");
	}

	public get west(): Component {
		if(!this._west) {
			throw new Error("Set the west panel first");
		}
		return this._west;
	}

	/**
	 * Slide the panel in
	 */
	public open() {
		this.west.el.classList.add("active");
	}

	/**
	 * Slide the panel out
	 */
	public close() {
		this.west.el.classList.remove("active");
	}

	/**
	 * Check if the panel is open on top of the rest, as on smaller screens
	 */
	public isOverlay(): boolean {
		return !!this._west && this._west.el.classList.contains("active") && getComputedStyle(this._west.el).position == "absolute";
	}

	/**
	 * A button that opens the panel, for next to the rest
	 *
	 * @param cfg For example another icon and title
	 */
	public openButton(cfg: Config<Button> = {}): Button {
		return btn({
			icon: "menu",
			title: t("Show sidebar"),
			...cfg,
			cls: this.deviceCls + (cfg.cls ? " " + cfg.cls : ""),
			handler: () => this.open()
		});
	}

	/**
	 * A button that closes the panel, for in the panel
	 */
	public closeButton(): Button {
		return btn({
			cls: this.deviceCls,
			icon: "close",
			title: t("Close sidebar"),
			handler: () => this.close()
		});
	}
}
