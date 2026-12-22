import {FileOption, FileOptions} from "./FileOptions.js";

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
export interface FileShareOption extends FileOption<FileShareItem> {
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
export class FileShare extends FileOptions<FileShareItem, FileShareOption> {
	protected run(option: FileShareOption, items: FileShareItem[]) {
		return option.share(items);
	}
}

export const fileShare = new FileShare();
