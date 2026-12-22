import {btn, Button, MaterialIcon, Window} from "@intermesh/goui";

/**
 * A file or folder of the files module that the user shares
 */
export interface FileShareItem {
	/**
	 * The ID of the file or folder
	 */
	id: string,
	/**
	 * File name with extension, like "report.docx"
	 */
	name: string,
	isFolder: boolean,
	/**
	 * The content. A folder has none.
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
	 * Whether the user may change the file. The server must check it again.
	 */
	mayWrite: boolean
}

/**
 * A way to share files, like "Email files"
 */
export interface FileShareOption {
	/**
	 * Unique ID, like "legacy/email"
	 */
	id: string,
	/**
	 * Translated name for the "Share" menu
	 */
	name: string,
	icon: MaterialIcon,
	/**
	 * Whether the option is in the menu for these items. There's always at least one.
	 */
	supports: (items: FileShareItem[]) => boolean,
	/**
	 * Share the items. An error is shown to the user.
	 */
	share: (items: FileShareItem[]) => void | Promise<void>
}

/**
 * The options that modules add to the "Share" menu of the files module, for one file or for a selection.
 *
 * A module registers its option when the user is authenticated:
 *
 * ```
 * fileShare.register({
 * 	id: "legacy/email",
 * 	name: t("Email files"),
 * 	icon: "mail",
 * 	supports: items => items.every(item => !item.isFolder),
 * 	share: items => ...
 * });
 * ```
 */
export class FileShare {

	private readonly options: FileShareOption[] = [];

	/**
	 * Register an option. An option with the same ID is replaced.
	 */
	public register(option: FileShareOption) {
		const index = this.options.findIndex(o => o.id === option.id);
		if (index === -1) {
			this.options.push(option);
		} else {
			this.options[index] = option;
		}
	}

	/**
	 * The options for the items, in the order they registered
	 */
	public supporting(items: FileShareItem[]): FileShareOption[] {
		return items.length ? this.options.filter(o => o.supports(items)) : [];
	}

	/**
	 * A menu button for every option that supports the items
	 */
	public buttons(items: FileShareItem[]): Button[] {
		return this.supporting(items).map(option => btn({
			itemId: option.id,
			text: option.name,
			icon: option.icon,
			handler: async () => {
				try {
					await option.share(items);
				} catch (e) {
					void Window.error(e);
				}
			}
		}));
	}
}

export const fileShare = new FileShare();
