import {FileOption, FileOptions} from "./FileOptions.js";
import {FileShareItem} from "./FileShare.js";

/**
 * A file or folder of the files module that an action is for
 */
export interface FileActionItem extends FileShareItem {
	/**
	 * Whether the user may add files to the folder that the item is in. The server must check it again.
	 */
	mayAddToFolder: boolean
}

/**
 * Something to do with files, like "Save as PDF"
 */
export interface FileAction extends FileOption<FileActionItem> {
	/**
	 * Do it. An error is shown to the user, and the files module shows what changed on the server afterwards.
	 */
	run: (items: FileActionItem[]) => void | Promise<void>
}

/**
 * The actions that modules add to the menu of a file in the files module, for one file or for a selection.
 *
 * A module registers its action when the user is authenticated:
 *
 * ```
 * fileActions.register({
 * 	id: "business/fileconverter/download",
 * 	name: t("Download as PDF"),
 * 	icon: "picture_as_pdf",
 * 	supports: items => items.length === 1 && fileExtension(items[0].name) === "docx",
 * 	run: ([item]) => ...
 * });
 * ```
 */
export class FileActions extends FileOptions<FileActionItem, FileAction> {
	/**
	 * Called when an action is done, also when it failed. The files module loads the changes of the server with it.
	 */
	public afterRun?: () => void;

	protected async run(action: FileAction, items: FileActionItem[]) {
		try {
			await action.run(items);
		} finally {
			this.afterRun?.();
		}
	}
}

export const fileActions = new FileActions();
