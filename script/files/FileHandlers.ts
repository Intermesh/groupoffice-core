import {btn, hr, MaterialIcon, Menu, menu, t, Window} from "@intermesh/goui";

/**
 * What a file handler opens: a blob, like an e-mail attachment, the value of an attachment field or the content of a
 * file of the files module. It never holds a file ID, so handlers don't depend on the files module.
 *
 * A file of the old files module has no blob. It's opened with a target, by its file ID.
 */
export interface FileHandlerItem {
	/**
	 * File name with extension, like "report.docx"
	 */
	name: string,
	/**
	 * Not set for a file of the old files module, which always comes with a target
	 */
	blobId?: string,
	/**
	 * Content type, like "application/pdf"
	 */
	mediaType?: string,
	/**
	 * Size in bytes
	 */
	size?: number,
	/**
	 * The files that the item is shown with, in their order, like the attachments of a message. The item may be among
	 * them. A handler that shows more than one file, like the image viewer, lets the user browse through them.
	 */
	siblings?: FileHandlerItem[]
}

/**
 * The file that changes are saved to. Without a target a handler opens the item read-only.
 *
 * The editors save on the server, so the target only names the file: a handler passes it to its server side, which
 * checks the permission again.
 */
export interface FileHandlerTarget {
	fileId: string | number,
	name: string,
	/**
	 * False when the user may only read the file. The handler opens it read-only then.
	 */
	mayWrite: boolean
}

/**
 * A program that opens files, like the browser or an office editor
 */
export interface FileHandler {
	/**
	 * Unique ID, like "browser" or "community/documentserver"
	 */
	id: string,
	/**
	 * Translated name for the "Open with" menu
	 */
	name: string,
	icon: MaterialIcon,
	/**
	 * Whether the handler can open the item
	 *
	 * @param item
	 * @param target The file that changes are saved to. Not given for an item that isn't a file of the files module, like
	 * 	an attachment, so a program that only works with files can leave it out.
	 */
	supports: (item: FileHandlerItem, target?: FileHandlerTarget) => boolean,
	/**
	 * Whether the handler is preferred for the item when the user has no default for its extension. For example, an
	 * editor for the documents it can edit.
	 */
	isDefault?: (item: FileHandlerItem) => boolean,
	/**
	 * Open the item
	 *
	 * @param item
	 * @param target The file that changes are saved to. Open the item read-only when not given.
	 */
	open: (item: FileHandlerItem, target?: FileHandlerTarget) => void | Promise<void>
}

/**
 * Keeps the handler that a user chose as default for a file extension, see {@link FileHandlers.defaults}.
 */
export interface FileHandlerDefaults {
	/**
	 * @param extension In lower case, without the dot
	 * @return The ID of the handler, or undefined when the user has no default
	 */
	get: (extension: string) => string | undefined,

	/**
	 * Save the default of the user. Without it the "Open with" menu has no "Default program".
	 *
	 * @param extension In lower case, without the dot
	 * @param handlerId The ID of the handler, or undefined to remove the default
	 */
	set?: (extension: string, handlerId: string | undefined) => Promise<void>
}

/**
 * Saves an item as a file, for "Save as" in the "Open with" menu. The files module registers it with
 * {@link FileHandlers.saveAs}: it lets the user pick a folder and adds the blob there.
 *
 * @return The new file, or undefined when the user cancelled
 */
export type FileHandlerSaveAs = (item: FileHandlerItem) => Promise<FileHandlerTarget | undefined>;

/**
 * Lower case extension of a file name without the dot. Empty when the name has none.
 */
export function fileExtension(name: string): string {
	const dot = name.lastIndexOf(".");
	return dot === -1 ? "" : name.substring(dot + 1).toLowerCase();
}

const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp"];

/**
 * Whether an item is an image that the browser shows. SVG isn't: the server only sends it as a download.
 */
export function isViewableImage(item: FileHandlerItem): boolean {
	const type = (item.mediaType ?? "").toLowerCase();
	if (type.startsWith("image/")) {
		return type !== "image/svg+xml";
	}
	return IMAGE_EXTENSIONS.includes(fileExtension(item.name));
}

/**
 * Count the items in the text of a vCard or iCalendar file, so a handler can open one item in its dialog and offer to
 * import several.
 *
 * @param text The content of the file
 * @param component "VCARD" for contacts, "VEVENT" for events or "VTODO" for tasks
 * @return The number of items. Components with the same UID are one item, like an event with its changed occurrences.
 */
export function countVObjects(text: string, component: "VCARD" | "VEVENT" | "VTODO"): number {
	// long lines are folded: the next line starts with a space or tab
	const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/),
		begin = "BEGIN:" + component, end = "END:" + component,
		uids = new Set<string>();

	let count = 0, depth = 0, inside = false, uid: string | undefined;

	for (const raw of lines) {
		const line = raw.trim(), upper = line.toUpperCase();
		if (!inside) {
			if (upper === begin) {
				inside = true;
				depth = 0;
				uid = undefined;
			}
			continue;
		}

		if (upper.startsWith("BEGIN:")) {
			// a component inside it, like the alarm of an event
			depth++;
		} else if (upper === end && depth === 0) {
			inside = false;
			if (uid === undefined) {
				count++;
			} else if (!uids.has(uid)) {
				uids.add(uid);
				count++;
			}
		} else if (upper.startsWith("END:")) {
			depth--;
		} else if (depth === 0) {
			const m = /^UID(?:;[^:]*)?:(.*)$/i.exec(line);
			if (m) {
				uid = m[1].trim();
			}
		}
	}

	return count;
}

/**
 * The images to browse through when an image is opened: the item and its viewable siblings that have a blob, in the
 * order of the siblings. Only the item itself when it isn't among them.
 *
 * @return The images, and the index of the item in them
 */
export function viewableImages(item: FileHandlerItem): { images: FileHandlerItem[], index: number } {
	const same = (other: FileHandlerItem) => other === item || (!!item.blobId && other.blobId === item.blobId && other.name === item.name);
	const images = (item.siblings ?? []).filter(s => same(s) || (s.blobId && isViewableImage(s)));
	const index = images.findIndex(same);

	return index === -1 ? {images: [item], index: 0} : {images, index};
}

/**
 * File handlers: one set of "Open with" programs that every module can use, for a blob or for a file of the files
 * module.
 *
 * A module registers its handler in the init() of its Index.ts:
 *
 * ```
 * fileHandlers.register({
 * 	id: "community/documentserver",
 * 	name: t("Document server"),
 * 	icon: "edit_document",
 * 	supports: item => EXTENSIONS.includes(fileExtension(item.name)),
 * 	open: (item, target) => ...
 * });
 * ```
 *
 * Use the registry {@link fileHandlers}, which has "Open in browser" and "Download" built in. They support every item,
 * so there's always a handler.
 */
export class FileHandlers {

	private readonly handlers: FileHandler[] = [];

	/**
	 * @param builtIn Handlers that come after those of the modules
	 */
	constructor(private readonly builtIn: FileHandler[] = []) {
	}

	/**
	 * The user's default handler per file extension. Without a default for an extension the handlers decide with
	 * isDefault().
	 */
	public defaults?: FileHandlerDefaults;

	/**
	 * Saves an item as a file. Without it there's no "Save as".
	 */
	public saveAs?: FileHandlerSaveAs;

	/**
	 * Register a handler. A handler with the same ID is replaced.
	 */
	public register(handler: FileHandler) {
		const index = this.handlers.findIndex(h => h.id === handler.id);
		if (index === -1) {
			this.handlers.push(handler);
		} else {
			this.handlers[index] = handler;
		}
	}

	/**
	 * All handlers: those of the modules in the order they registered, then the built-in ones
	 */
	public all(): FileHandler[] {
		return [...this.handlers, ...this.builtIn];
	}

	/**
	 * The handlers that can open the item: those of the modules in the order they registered, then the built-in ones.
	 */
	public supporting(item: FileHandlerItem, target?: FileHandlerTarget): FileHandler[] {
		return this.all().filter(h => h.supports(item, target));
	}

	/**
	 * The handler that opens the item when the user doesn't choose one: the user's default for the extension, else the
	 * first handler that says it's the default, else the first that supports the item and doesn't say that it isn't.
	 */
	public defaultFor(item: FileHandlerItem, target?: FileHandlerTarget): FileHandler {
		const supporting = this.supporting(item, target);

		const id = this.defaults?.get(fileExtension(item.name));

		return (id !== undefined ? supporting.find(h => h.id === id) : undefined)
			?? supporting.find(h => h.isDefault?.(item))
			?? supporting.find(h => !h.isDefault)
			?? supporting[0];
	}

	/**
	 * Open the item with the default handler
	 *
	 * @param item
	 * @param target The file that changes are saved to. The item opens read-only when not given.
	 */
	public openWith(item: FileHandlerItem, target?: FileHandlerTarget): Promise<void> {
		return this.open(this.defaultFor(item, target), item, target);
	}

	/**
	 * The "Open with" menu for a button or a row menu, with the handlers that can open the item
	 *
	 * An item without a target also gets "Save as" when a module saves files, see {@link saveAs}.
	 *
	 * ```
	 * btn({text: t("Open with"), menu: fileHandlers.openWithMenu(item)})
	 * ```
	 *
	 * The menu is filled again every time it shows, because modules register their handlers after the page loads. So
	 * the item and target can be functions too, for the menu of a table row:
	 *
	 * ```
	 * btn({text: t("Open with"), menu: fileHandlers.openWithMenu(() => this.selectedItem())})
	 * ```
	 *
	 * @param item The item, or a function that returns the item when the menu shows. The menu is empty without an item.
	 * @param target The file that changes are saved to, or a function that returns it. The item opens read-only when not
	 * given. The function may return a promise, when the server has to make the file first. The menu shows that it's
	 * loading until then, so that a click on a program opens it directly: browsers block a window that opens later.
	 */
	public openWithMenu(item: FileHandlerItem | (() => FileHandlerItem | undefined), target?: FileHandlerTarget | (() => FileHandlerTarget | undefined | Promise<FileHandlerTarget | undefined>)): Menu {
		let filling = 0;
		const m = menu({
			listeners: {
				beforeshow: () => {
					fill();
				}
			}
		});

		const fill = () => {
			const current = ++filling;
			m.items.clear();

			const i = typeof item == "function" ? item() : item;
			if (!i) {
				return;
			}

			const tg = typeof target == "function" ? target() : target;
			if (!(tg instanceof Promise)) {
				addItems(i, tg);
				return;
			}

			m.items.add(btn({itemId: "loading", text: t("Loading..."), disabled: true}));
			tg.then(loaded => {
				// the menu may show for another row already
				if (current === filling) {
					m.items.clear();
					addItems(i, loaded);
					if (!m.hidden) {
						m.align();
					}
				}
			}).catch(e => {
				if (current === filling) {
					m.hide();
					void Window.error(e);
				}
			});
		};

		const addItems = (i: FileHandlerItem, tg?: FileHandlerTarget) => {
			m.items.add(...this.supporting(i, tg).map(handler => btn({
				itemId: handler.id,
				text: handler.name,
				icon: handler.icon,
				handler: () => {
					void this.open(handler, i, tg);
				}
			})));

			const defaultMenu = this.defaultMenu(i, tg);
			if (defaultMenu) {
				m.items.add(hr(), btn({
					itemId: "default",
					text: t("Default program"),
					icon: "settings",
					menu: defaultMenu
				}));
			}

			if (!tg && this.saveAs) {
				m.items.add(hr(), btn({
					itemId: "saveas",
					text: t("Save as"),
					icon: "save_as",
					handler: () => {
						void this.saveAsAndOpen(i);
					}
				}));
			}
		};

		fill();

		return m;
	}

	/**
	 * The menu that sets the handler that opens files with the extension of the item from now on. The current one is
	 * checked; "Automatic" removes the choice of the user.
	 *
	 * @return Undefined when defaults can't be saved, or the item has no extension
	 */
	private defaultMenu(item: FileHandlerItem, target?: FileHandlerTarget): Menu | undefined {
		const extension = fileExtension(item.name),
			defaults = this.defaults;
		if (!defaults?.set || !extension) {
			return undefined;
		}

		const supporting = this.supporting(item, target),
			// a default that can't open the item isn't used, see defaultFor()
			current = supporting.find(h => h.id === defaults.get(extension))?.id;

		const set = (handlerId: string | undefined) => {
			defaults.set!(extension, handlerId).catch(e => {
				void Window.error(e);
			});
		};

		return menu({},
			...supporting.map(handler => btn({
				itemId: handler.id,
				text: handler.name,
				icon: handler.id === current ? "check" : undefined,
				handler: () => set(handler.id)
			})),
			hr(),
			btn({
				itemId: "automatic",
				text: t("Automatic"),
				icon: current === undefined ? "check" : undefined,
				handler: () => set(undefined)
			})
		);
	}

	/**
	 * Save the item as a file with the {@link saveAs} of a module, and open the file, which can be edited then
	 *
	 * @return The new file, or undefined when the user cancelled or no module saves files
	 */
	public async saveAsAndOpen(item: FileHandlerItem): Promise<FileHandlerTarget | undefined> {
		if (!this.saveAs) {
			return undefined;
		}

		let target;
		try {
			target = await this.saveAs(item);
		} catch (e) {
			void Window.error(e);
			return undefined;
		}

		if (target) {
			await this.openWith({...item, name: target.name}, target);
		}

		return target;
	}

	private async open(handler: FileHandler, item: FileHandlerItem, target?: FileHandlerTarget) {
		try {
			await handler.open(item, target);
		} catch (e) {
			void Window.error(e);
		}
	}
}
