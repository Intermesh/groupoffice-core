/**
 * Files facade
 *
 * Modules use this to pick, open and save files of the files module, instead of the components of the files module
 * itself. The new files module registers itself with setProvider(). Without it, this uses the old files module. The IDs are those of the files service on the server in both cases.
 *
 * ExtJS code reaches it through `window.groupofficeCore.files`. To show the folder of an entity, use
 * browseEntityFolder() of FilesDetailPanel.
 */

/**
 * A file that the user picked
 */
export interface PickedFile {
	id: number,
	name: string,
	/**
	 * Path in the files module, like "users/john/report.pdf". It's not a path on disk.
	 */
	path: string,
	size: number,
	extension: string,
	type: string
}

/**
 * A file that the user picked, as a blob
 */
export interface PickedBlob {
	blobId: string,
	name: string,
	size?: number,
	type?: string
}

/**
 * A folder that the user picked
 */
export interface PickedFolder {
	/**
	 * Undefined for a virtual folder, like "Shared"
	 */
	id?: number,
	/**
	 * Path in the files module, like "users/john". It's not a path on disk.
	 */
	path: string
}

export interface PickFilesConfig {
	/**
	 * The folder at the top of the tree. All folders when not given.
	 */
	rootFolderId?: number,
	/**
	 * The folder that is opened. The root folder when not given.
	 */
	folderId?: number,
	/**
	 * Comma separated file extensions, like "jpg,png"
	 */
	extensions?: string,
	/**
	 * Pick more than one file. True when not given.
	 */
	multiSelect?: boolean
}

export interface PickFolderConfig {
	/**
	 * The folder at the top of the tree. All folders when not given.
	 */
	rootFolderId?: number,
	/**
	 * The folder that is selected when the dialog opens
	 */
	folderId?: number,
	/**
	 * Only let the user pick a folder that they may add files to. The dialogs of the old module don't check it, so the
	 * server must do that anyway.
	 */
	writable?: boolean
}

export interface SaveAsConfig {
	/**
	 * The proposed file name
	 */
	name: string,
	/**
	 * The folder that is opened. The top of the tree when not given.
	 */
	folderId?: number,
	/**
	 * Remember the size and position of the dialog under this ID
	 */
	stateId?: string
}

export interface SaveAsResult {
	folderId: number,
	name: string,
	/**
	 * The dialog, to mask it while saving with dialog.el.mask() and dialog.el.unmask(). dialog.hide() closes it.
	 */
	dialog: any
}

/**
 * A file or folder in the {@link FilesDetailPanel}
 */
export interface FilesPanelRecord {
	id: number | string,
	name: string,
	/** Formatted for the user */
	mtime: string,
	/** "folder" for a folder */
	extension: string,
	musername: string,
	mayDelete?: boolean,
	/** For the file handlers. Only the name is known when it's not given. */
	item?: FileHandlerItem,
	target?: FileHandlerTarget
}

/**
 * What a files module does for the other modules, see the functions of {@link Files} with the same names
 */
export interface FilesProvider {
	openFile(fileId: number | string): void,
	openFileByPath(path: string): void,
	/** Resolves when the user closes the folder */
	openFolder(folderId: number | string, openFolderId?: number | string): Promise<void>,
	inlineUrl(fileId: number | string): string,
	downloadUrl(fileId: number | string): string,
	/** Show the details of a file or folder. Resolves when the user closes it. */
	showProperties(id: number | string): Promise<void>,
	/** The files and folders in a folder, the last modified first */
	list(folderId: number | string, limit: number): Promise<{records: FilesPanelRecord[], total: number}>,
	/** Delete a file or folder after asking the user */
	remove(id: number | string): Promise<void>,
	/**
	 * Upload files, and show the progress and errors
	 *
	 * @param source The files, or what's dropped
	 * @param getFolderId Gives the folder, which is made first when it doesn't exist
	 */
	upload(source: File[] | DataTransfer, getFolderId: () => Promise<number | string>): Promise<void>,
	pickFiles(config: PickFilesConfig): Promise<PickedFile[]>,
	pickBlobs(config: PickFilesConfig): Promise<PickedBlob[]>,
	pickFolder(config: PickFolderConfig): Promise<PickedFolder | undefined>,
	saveAs(config: SaveAsConfig, save: (result: SaveAsResult) => void): void,
	getFolder(folderId: number | string): Promise<PickedFolder>,
	entityFolder(entity: string, entityId: number | string): Promise<PickedFolder>,
	/** Let the user make a document from a template. Resolves when it's saved, or when the user cancels. */
	newDocument(source: DocumentSource): Promise<void>
}

import {viewFile} from "../components/MediaWindow.js";
import type {FileHandlerItem, FileHandlerTarget} from "./FileHandlers.js";
import {type DocumentSource, fileTemplates} from "./FileTemplates.js";

/**
 * The folder API of the old files module. It's imported when it's needed, because a normal import makes a loop: it
 * uses the JMAP code, which uses the components, which use this file.
 */
async function folderApi() {
	const {LegacyApi} = await import("../LegacyApi.js");
	return new LegacyApi("files", "folder");
}

class Files {

	private saveAsDialogs: Record<string, any> = {};
	/** The files module that's used instead of the old one */
	public provider?: FilesProvider;

	/**
	 * Use another files module than the old one
	 */
	public setProvider(provider: FilesProvider | undefined) {
		this.provider = provider;
	}

	/**
	 * Get the path of a folder
	 */
	public async getFolder(folderId: number | string): Promise<PickedFolder> {
		if (this.provider) {
			return this.provider.getFolder(folderId);
		}
		const {data} = await (await folderApi()).post("load", {id: folderId});
		return {id: parseInt(folderId + ""), path: data.path};
	}

	/**
	 * Get the folder of an item, to pick a file from it or to save one in it. It's made when it doesn't exist, which
	 * requires write permission on the item.
	 *
	 * @param entity The name of the entity, like "Contact"
	 * @param entityId
	 */
	public async entityFolder(entity: string, entityId: number | string): Promise<PickedFolder> {
		if (this.provider) {
			return this.provider.entityFolder(entity, entityId);
		}
		const result = await (await folderApi()).post("checkModelFolder", {
			mustExist: true,
			model: entity,
			id: entityId
		});
		return {id: parseInt(result.files_folder_id), path: result.path};
	}

	/**
	 * Whether the user can make a document from a template that's filled in with an item, see {@link newDocument}. The
	 * business module documenttemplates does that.
	 */
	public canFillDocuments(): boolean {
		return !!this.provider && !!fileTemplates.filler;
	}

	/**
	 * Let the user make a document from a template, filled in with an item and saved in its folder
	 *
	 * @param entity The name of the entity, like "Contact"
	 * @param entityId
	 * @return Resolves when the document is saved, or when the user cancels
	 */
	public newDocument(entity: string, entityId: number | string): Promise<void> {
		return this.provider ? this.provider.newDocument({entity, entityId: entityId + ""}) : Promise.resolve();
	}

	/**
	 * Whether the files module is available to the user
	 */
	public isAvailable(): boolean {
		return !!this.provider || go.Modules.isAvailable("legacy", "files");
	}

	/**
	 * Open a file with the default program or editor, or let the user choose one
	 *
	 * @param fileId
	 * @param chooseHandler Let the user choose the program. Only for the old files module.
	 */
	public openFile(fileId: number | string, chooseHandler = false) {
		if (this.provider) {
			this.provider.openFile(fileId);
			return;
		}
		const config: Record<string, any> = {id: fileId};
		if (chooseHandler) {
			config.all = "1";
		}
		GO.files.openFile(config);
	}

	/**
	 * Open a file by its path in the files module, like the value of a file custom field
	 */
	public openFileByPath(path: string) {
		if (this.provider) {
			this.provider.openFileByPath(path);
			return;
		}
		GO.files.launchFile({path});
	}

	/**
	 * Open a folder in the file browser
	 *
	 * @param folderId The folder at the top of the tree
	 * @param openFolderId The folder that is opened, a subfolder of folderId
	 */
	public openFolder(folderId: number | string, openFolderId?: number | string) {
		if (this.provider) {
			void this.provider.openFolder(folderId, openFolderId);
			return;
		}
		GO.files.openFolder(folderId, openFolderId);
	}

	/**
	 * Open a folder in the file browser and wait until the user closes it
	 *
	 * @param folderId
	 * @param entity The entity that the folder belongs to, so new files are linked to it
	 */
	public browseFolder(folderId: number, entity?: {name: string, id: string | number}): Promise<void> {
		if (this.provider) {
			return this.provider.openFolder(folderId);
		}
		const fb = GO.files.openFolder(folderId);
		if (entity) {
			fb.model_name = entity.name;
			fb.model_id = entity.id;
		}

		return new Promise(resolve => {
			GO.files.fileBrowserWin.on("hide", () => {
				fb.model_id = null;
				fb.model_name = null;
				resolve();
			}, undefined, {single: true});
		});
	}

	/**
	 * Download a file
	 */
	public download(fileId: number | string) {
		if (this.provider) {
			window.open(this.provider.downloadUrl(fileId));
			return;
		}
		GO.files.downloadFile(fileId);
	}

	/**
	 * Show a file in the browser. Audio and video play in a window of the page.
	 *
	 * @param fileId
	 * @param name File name, to detect audio and video
	 */
	public view(fileId: number | string, name?: string) {
		viewFile(this.inlineUrl(fileId), name);
	}

	/**
	 * The URL that sends a file inline, to show it in the page
	 */
	public inlineUrl(fileId: number | string): string {
		if (this.provider) {
			return this.provider.inlineUrl(fileId);
		}
		return GO.url("files/file/download", {id: fileId, inline: true});
	}

	/**
	 * Show the properties of a file
	 */
	public showFileProperties(fileId: number | string) {
		if (this.provider) {
			void this.provider.showProperties(fileId);
			return;
		}
		GO.files.showFilePropertiesDialog(fileId);
	}

	/**
	 * Show the properties of a folder
	 */
	public showFolderProperties(folderId: number | string) {
		if (this.provider) {
			void this.provider.showProperties(folderId);
			return;
		}
		GO.files.showFolderPropertiesDialog(folderId);
	}

	private openSelectFileBrowser(config: PickFilesConfig, blobs: boolean, handler: (result: any) => void): Promise<void> {
		GO.files.createSelectFileBrowser();

		return new Promise(resolve => {
			GO.selectFileBrowser.setFileClickHandler((result: any) => {
				handler(result);
				GO.selectFileBrowserWindow.hide();
			}, this, blobs);

			GO.selectFileBrowserWindow.on("hide", () => resolve(), undefined, {single: true});

			GO.selectFileBrowser.setFilesFilter(config.extensions ?? '');
			GO.selectFileBrowser.setRootID(config.rootFolderId ?? 0, config.folderId ?? config.rootFolderId ?? 0);
			GO.selectFileBrowserWindow.show();
		});
	}

	/**
	 * Let the user pick files
	 *
	 * @return The picked files. Empty when the user closed the dialog.
	 */
	public async pickFiles(config: PickFilesConfig = {}): Promise<PickedFile[]> {
		if (this.provider) {
			return this.provider.pickFiles(config);
		}
		let picked: PickedFile[] = [];
		await this.openSelectFileBrowser(config, false, (record: any) => {
			const selected = GO.selectFileBrowser.getSelectedGridRecords();
			const records = selected.length ? selected : [record];
			picked = records.filter((r: any) => r && r.data.extension != "folder").map((r: any) => ({
				id: parseInt(r.data.id),
				// the name is the full path when searching
				name: r.data.name.substring(r.data.name.lastIndexOf('/') + 1),
				path: r.data.path,
				size: parseInt(r.data.size),
				extension: r.data.extension,
				type: r.data.type
			}));
		});
		return picked;
	}

	/**
	 * Let the user pick files and get them as blobs, like for attachments
	 *
	 * @return The blobs of the picked files. Empty when the user closed the dialog.
	 */
	public async pickBlobs(config: PickFilesConfig = {}): Promise<PickedBlob[]> {
		if (this.provider) {
			return this.provider.pickBlobs(config);
		}
		let picked: PickedBlob[] = [];
		await this.openSelectFileBrowser(config, true, (blobs: PickedBlob[]) => {
			picked = blobs;
		});
		return picked;
	}

	/**
	 * Let the user pick a folder
	 *
	 * @return The folder or undefined when the user closed the dialog
	 */
	public pickFolder(config: PickFolderConfig = {}): Promise<PickedFolder | undefined> {
		if (this.provider) {
			return this.provider.pickFolder(config);
		}
		return new Promise(resolve => {
			let picked: PickedFolder | undefined;
			const dlg = new GO.files.SelectFolderDialog({
				handler: (_dlg: any, path: string, node: any) => {
					const id = parseInt(node.attributes.id);
					picked = {id: isNaN(id) ? undefined : id, path};
				}
			});

			const loader = dlg.foldersTree.getLoader();
			if (config.rootFolderId) {
				loader.baseParams.root_folder_id = config.rootFolderId;
			}
			if (config.folderId) {
				loader.baseParams.expand_folder_id = config.folderId;
				loader.on("load", (_loader: any, node: any) => {
					const selected = node.findChild('id', config.folderId, true);
					if (selected) {
						dlg.foldersTree.getSelectionModel().select(selected);
					}
				});
			}

			dlg.on("hide", () => {
				resolve(picked);
				dlg.destroy();
			}, undefined, {single: true});
			dlg.show();
		});
	}

	/**
	 * Let the user pick a folder and a name to save a file
	 *
	 * The dialog asks before a file with the name is replaced. Then save() is called. It saves the file and closes the
	 * dialog with `result.dialog.hide()`, so the dialog stays open when saving fails.
	 *
	 * @param config
	 * @param save Called when the user clicks "Ok"
	 */
	public saveAs(config: SaveAsConfig, save: (result: SaveAsResult) => void) {
		if (this.provider) {
			this.provider.saveAs(config, save);
			return;
		}
		const stateId = config.stateId ?? "files-save-as";
		if (!this.saveAsDialogs[stateId]) {
			this.saveAsDialogs[stateId] = new GO.files.SaveAsDialog({
				stateId,
				stateful: !!config.stateId
			});
		}

		this.saveAsDialogs[stateId].show({
			folder_id: config.folderId ?? 0,
			filename: config.name,
			handler: (dialog: any, folderId: number | string, name: string) => {
				save({folderId: parseInt(folderId + ""), name, dialog});
			}
		});
	}
}

/**
 * Files facade
 *
 * @see Files
 */
export const files = new Files();
