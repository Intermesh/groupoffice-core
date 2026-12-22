import {comp, Component} from "@intermesh/goui";
import {FileHandlerItem, FileHandlerTarget} from "./FileHandlers.js";

/**
 * Shows what's in a file, small and without buttons, like the first page of a document
 */
export interface FilePreview {
	/**
	 * Unique ID, like "image" or "community/documentserver"
	 */
	id: string,
	/**
	 * Whether there can be a preview of the item
	 */
	supports: (item: FileHandlerItem) => boolean,
	/**
	 * Make the preview. Without a component, or with an error, the next preview that supports the item is tried.
	 *
	 * The component is removed when another file shows, so stop what it does in its "remove" event.
	 *
	 * @param item
	 * @param target The file, when the item is a file of the files module
	 */
	create: (item: FileHandlerItem, target?: FileHandlerTarget) => Component | undefined | Promise<Component | undefined>
}

/**
 * The previews of files: one set that every module can use and add to.
 *
 * A module registers its preview when the user is authenticated:
 *
 * ```
 * filePreviews.register({
 * 	id: "community/documentserver",
 * 	supports: item => fileExtension(item.name) === "docx",
 * 	create: async item => comp({...})
 * });
 * ```
 *
 * Use the registry {@link filePreviews}, which has images, PDF, audio and video built in, and show them with a
 * {@link FilePreviewPanel}.
 */
export class FilePreviews {
	private readonly previews: FilePreview[] = [];

	/**
	 * @param builtIn Previews that come after those of the modules
	 */
	constructor(private readonly builtIn: FilePreview[] = []) {
	}

	/**
	 * Register a preview. A preview with the same ID is replaced.
	 */
	public register(preview: FilePreview) {
		const index = this.previews.findIndex(p => p.id === preview.id);
		if (index === -1) {
			this.previews.push(preview);
		} else {
			this.previews[index] = preview;
		}
	}

	/**
	 * The previews that support the item: those of the modules in the order they registered, then the built-in ones
	 */
	public supporting(item: FileHandlerItem): FilePreview[] {
		return [...this.previews, ...this.builtIn].filter(p => p.supports(item));
	}

	/**
	 * Make the preview of an item with the first one that can
	 *
	 * @return Undefined when there's none
	 */
	public async create(item: FileHandlerItem, target?: FileHandlerTarget): Promise<Component | undefined> {
		for (const preview of this.supporting(item)) {
			try {
				const component = await preview.create(item, target);
				if (component) {
					return component;
				}
			} catch (e) {
				// a damaged file, for example. The user still sees the file itself.
				console.warn("No preview by " + preview.id, e);
			}
		}
		return undefined;
	}
}

/**
 * Shows the preview of one file at a time. It's hidden when the file has none.
 */
export class FilePreviewPanel extends Component {
	/** What shows or is being made */
	private key?: string;

	/**
	 * @param previews
	 * @param delay Milliseconds to wait, so no previews are made of files that the user only passes with the arrow keys
	 */
	constructor(private readonly previews: FilePreviews, private readonly delay = 200) {
		super();
		this.cls = "file-preview";
		this.hidden = true;
	}

	/**
	 * Show the preview of a file, or nothing without an item. A file that shows already stays as it is, so a video
	 * plays on.
	 */
	public async showFile(item?: FileHandlerItem, target?: FileHandlerTarget) {
		const key = item && JSON.stringify([target?.fileId, item.blobId, item.name, item.mediaType]);
		if (key !== undefined && key === this.key) {
			return;
		}
		this.key = key;
		this.items.clear();
		this.hidden = true;
		if (!item || !this.previews.supporting(item).length) {
			return;
		}

		await new Promise(resolve => setTimeout(resolve, this.delay));
		if (this.key !== key) {
			return;
		}
		const component = await this.previews.create(item, target);
		// another file shows by now
		if (this.key !== key) {
			component?.remove();
			return;
		}
		if (component) {
			this.items.replace(component);
			this.hidden = false;
		}
	}
}

/**
 * An image as a preview, when it's loaded
 */
export function imagePreview(url: string, alt: string): Promise<Component> {
	return new Promise((resolve, reject) => {
		const component = comp({tagName: "img"}), img = component.el as HTMLImageElement;
		img.alt = alt;
		img.onload = () => resolve(component);
		img.onerror = () => reject(new Error("The image can't be shown"));
		img.src = url;
	});
}
