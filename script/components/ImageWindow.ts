import {btn, Button, comp, Component, t, tbar, Window} from "@intermesh/goui";

/**
 * An image that the {@link ImageWindow} shows
 */
export interface ViewedImage {
	/** The URL of the image, like a download URL that's sent inline */
	url: string,
	/** The file name, shown as the title */
	name: string,
	/** Download the image, for the download button */
	download?: () => void
}

/**
 * A window that shows images, one at a time, with buttons and the arrow keys for the previous and next one
 */
export class ImageWindow extends Window {
	private readonly image: Component<any, HTMLImageElement>;
	private readonly previousButton: Button;
	private readonly nextButton: Button;
	private readonly downloadButton: Button;
	private index = 0;

	/**
	 * @param images The images to browse through
	 * @param index The image to show first
	 */
	constructor(private readonly images: ViewedImage[], index = 0) {
		super();
		this.cls = "image-window";
		this.closable = true;
		this.resizable = true;
		this.maximizable = true;
		this.width = 900;
		this.height = 700;

		this.image = comp({tagName: "img", cls: "fit"}) as Component<any, HTMLImageElement>;
		this.items.add(
			comp({cls: "image-window-image", flex: 1}, this.image),
			tbar({cls: "border-top"},
				this.previousButton = btn({icon: "chevron_left", title: t("Previous"), handler: () => this.go(-1)}),
				this.nextButton = btn({icon: "chevron_right", title: t("Next"), handler: () => this.go(1)}),
				"->",
				this.downloadButton = btn({icon: "download", text: t("Download"), handler: () => this.images[this.index].download?.()})
			)
		);

		this.el.addEventListener("keydown", (e) => {
			if (e.key === "ArrowLeft") {
				this.go(-1);
			} else if (e.key === "ArrowRight") {
				this.go(1);
			}
		});

		this.showImage(index);
	}

	/**
	 * Show the previous or next image
	 */
	private go(step: number) {
		const index = this.index + step;
		if (index >= 0 && index < this.images.length) {
			this.showImage(index);
		}
	}

	private showImage(index: number) {
		this.index = index;
		const image = this.images[index];
		this.image.el.src = image.url;
		this.image.el.alt = image.name;
		this.title = this.images.length > 1 ? image.name + " (" + (index + 1) + "/" + this.images.length + ")" : image.name;
		const several = this.images.length > 1;
		this.previousButton.hidden = this.nextButton.hidden = !several;
		this.previousButton.disabled = index === 0;
		this.nextButton.disabled = index === this.images.length - 1;
		this.downloadButton.hidden = !image.download;
	}
}

/**
 * Show images in an {@link ImageWindow}
 *
 * @param images The images to browse through
 * @param index The image to show first
 */
export function viewImages(images: ViewedImage[], index = 0): ImageWindow {
	const win = new ImageWindow(images, index);
	win.show();
	return win;
}
