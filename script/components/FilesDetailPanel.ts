import {
	BaseEntity,
	browser,
	btn,
	Button,
	collapsebtn,
	column,
	comp,
	Component,
	createComponent,
	Config,
	h3,
	menu,
	menucolumn,
	store,
	Store,
	t,
	Table,
	table,
	tbar,
	win,
	Window
} from "@intermesh/goui";
import {LegacyApi} from "../LegacyApi.js";
import {client, jmapds} from "../jmap/index.js";
import {AclLevel} from "../auth/index.js";
import {modules} from "../Modules.js";
import {files, FilesPanelRecord, FilesProvider} from "../files/Files.js";
import {fileHandlers} from "../files/BuiltInFileHandlers.js";

type OverwriteChoice = "yes" | "yestoall" | "no" | "notoall" | "cancel";

const folderApi = new LegacyApi("files", "folder");
const fileApi = new LegacyApi("files", "file");

/**
 * Get the files folder of an entity and create it when it doesn't exist.
 *
 * Creating the folder requires write permission on the entity.
 *
 * @param entityName The entity name, e.g. "Contact"
 * @param entityId The entity ID
 * @return The folder ID
 */
export async function checkEntityFolder(entityName: string, entityId: string | number): Promise<number> {
	const folderId = (await files.entityFolder(entityName, entityId)).id!;

	// Update the entity in the store so it has the new folder without a reload from the server
	// @ts-ignore protected data of the store
	const entity = jmapds(entityName).data[entityId];
	if (entity) {
		entity.filesFolderId = folderId;
	}

	return folderId;
}

/**
 * Opens the files folder of an entity. The folder is created when it doesn't exist.
 *
 * @param entityName The entity name, e.g. "Contact"
 * @param entityId The entity ID
 * @return Resolves with the folder ID when the user closes the folder
 */
export async function browseEntityFolder(entityName: string, entityId: string | number): Promise<number> {
	const folderId = await checkEntityFolder(entityName, entityId);

	await files.browseFolder(folderId, {name: entityName, id: entityId});

	return folderId;
}

/**
 * Files panel for an entity in a {@link DetailPanel}
 *
 * Shows the latest files of the entity's files folder. Files can be uploaded with the button or by dropping them on the
 * panel. The panel can be collapsed and shows the number of files in the header then.
 */
export class FilesDetailPanel extends Component {

	private folderId?: number;
	private entity?: BaseEntity & { permissionLevel?: number, filesFolderId?: number, files_folder_id?: number };

	private readonly badgeCmp: Component;
	private readonly body: Component;
	private readonly table: Table<Store<FilesPanelRecord>>;
	private readonly emptyCmp: Component;
	private readonly browseBtn: Button;
	private readonly uploadBtn: Button;
	private readonly documentBtn: Button;
	private openWithBtn?: Button;

	/**
	 * Number of files shown
	 */
	public limit = 10;

	private total = 0;

	constructor(public readonly entityName: string) {
		super();

		this.cls = "card files-detail";

		// the collapse button saves the hidden state of the body
		this.body = comp({stateId: "files-detail-panel"},
			this.table = this.createTable(),

			this.emptyCmp = comp({cls: "files-detail-empty", hidden: true}),

			tbar({},
				this.browseBtn = btn({
					text: t("Browse files", "legacy", "files"),
					handler: () => {
						void this.browse();
					}
				}),
				this.uploadBtn = btn({
					text: t("Upload"),
					icon: "upload",
					handler: async () => {
						const files = await browser.pickLocalFiles(true);
						void this.upload(files);
					}
				}),
				this.documentBtn = btn({
					text: t("Document from template"),
					icon: "description",
					hidden: true,
					handler: () => {
						void this.newDocument();
					}
				})
			)
		);

		this.body.on("show", () => this.updateBadge());
		this.body.on("hide", () => this.updateBadge());

		const collapseBtn = collapsebtn({target: this.body});
		const header = tbar({cls: "files-detail-header"},
			h3(t("Files", "legacy", "files")),
			this.badgeCmp = comp({cls: "badge", hidden: true}),
			"->",
			collapseBtn
		);

		// a click on the header collapses or expands too. The button handles its own clicks.
		header.el.addEventListener("click", e => {
			if (!collapseBtn.el.contains(e.target as Node)) {
				collapseBtn.el.click();
			}
		});

		this.items.add(header, this.body);

		this.on("render", () => {
			this.initDropZone();
		})
	}

	/**
	 * Show the number of files in the header when the panel is collapsed
	 */
	private updateBadge() {
		this.badgeCmp.hidden = !this.body.hidden || !this.total;
	}

	private createTable() {
		return table({
			headers: false,
			store: store<FilesPanelRecord>(),
			columns: [
				column({
					id: "extension",
					width: 56,
					htmlEncode: false,
					renderer: (extension: string) => `<i class="icon label filetype filetype-${extension.htmlEncode()}"></i>`
				}),
				column({
					id: "name",
					htmlEncode: false,
					renderer: (name: string, record: FilesPanelRecord) => {
						const modified = [record.musername, record.mtime].filter(v => v).join(" " + t("at") + " ");
						return `<h3>${name.htmlEncode()}</h3><h4>${modified.htmlEncode()}</h4>`;
					}
				}),
				menucolumn({
					menu: menu({
							listeners: {
								beforeshow: ({target}) => {
									const record = this.table.store.get(parseInt(target.dataSet.rowIndex))!;
									target.findChild("download")!.hidden = record.extension == "folder";
									target.findChild("openwith")!.hidden = record.extension == "folder";
									target.findChild("delete")!.disabled = !(record.mayDelete ?? this.mayWrite());
								}
							}
						},
						btn({
							text: t("Open"),
							icon: "open_in_new",
							handler: (b) => {
								this.open(this.recordOfMenu(b));
							}
						}),
						this.openWithBtn = btn({
							itemId: "openwith",
							text: t("Open with"),
							icon: "open_in_new",
							menu: fileHandlers.openWithMenu(
								() => {
									const record = this.openWithRecord();
									return record && (record.item ?? {name: record.name});
								},
								() => {
									// the server checks the permission again
									const record = this.openWithRecord();
									return record && (record.target ?? {fileId: record.id, name: record.name, mayWrite: this.mayWrite()});
								}
							)
						}),
						btn({
							itemId: "download",
							text: t("Download"),
							icon: "file_download",
							handler: (b) => {
								this.download(this.recordOfMenu(b));
							}
						}),
						btn({
							text: t("Properties"),
							icon: "settings_applications",
							handler: (b) => {
								this.showProperties(this.recordOfMenu(b));
							}
						}),
						"-",
						btn({
							itemId: "delete",
							text: t("Delete"),
							icon: "delete",
							handler: (b) => {
								void this.delete(this.recordOfMenu(b));
							}
						})
					)
				})
			],
			listeners: {
				rowclick: ({storeIndex}) => {
					this.open(this.table.store.get(storeIndex)!);
				}
			}
		});
	}

	/**
	 * The record of the row that the "Open with" menu is shown for. Undefined while the table is created: the menu is
	 * filled once before there's a row.
	 */
	private openWithRecord(): FilesPanelRecord | undefined {
		const rowIndex = this.openWithBtn?.parent?.dataSet.rowIndex;
		return rowIndex === undefined ? undefined : this.table?.store.get(parseInt(rowIndex));
	}

	private recordOfMenu(b: Button): FilesPanelRecord {
		return this.table.store.get(parseInt(b.parent!.dataSet.rowIndex))!;
	}

	private initDropZone() {
		this.el.addEventListener("dragover", e => {
			if (!this.mayWrite() || !e.dataTransfer?.types.includes("Files")) {
				return;
			}
			e.preventDefault();
			this.el.classList.add("dragover");
		});

		this.el.addEventListener("dragleave", e => {
			if (!this.el.contains(e.relatedTarget as Node)) {
				this.el.classList.remove("dragover");
			}
		});

		this.el.addEventListener("drop", e => {
			this.el.classList.remove("dragover");
			if (!this.mayWrite() || !e.dataTransfer?.files.length) {
				return;
			}
			e.preventDefault();
			if (files.provider) {
				// this can have folders
				void this.uploadTo(files.provider, e.dataTransfer);
			} else {
				void this.upload(Array.from(e.dataTransfer.files));
			}
		});
	}

	private mayWrite() {
		return (this.entity?.permissionLevel ?? 0) >= AclLevel.WRITE;
	}

	/**
	 * Called by the {@link DetailPanel} when the entity loads
	 *
	 * @param entity
	 */
	public onLoad(entity: BaseEntity) {
		this.entity = entity;

		this.uploadBtn.disabled = this.documentBtn.disabled = !this.mayWrite();
		// only the new files module makes documents
		this.documentBtn.hidden = !files.provider;

		void this.load(this.entity.files_folder_id ?? this.entity.filesFolderId);
	}

	/**
	 * Reload the files
	 *
	 * @param folderId The folder of the entity, when it was made after the entity was loaded
	 */
	public reload(folderId = this.folderId) {
		return this.load(folderId);
	}

	private async load(folderId?: number) {
		this.folderId = folderId || undefined;
		this.browseBtn.text = t("Browse files", "legacy", "files");

		if (!this.folderId) {
			this.browseBtn.disabled = !this.mayWrite();
			this.setFiles([], 0);
			return;
		}

		this.browseBtn.disabled = false;
		this.mask();
		try {
			if (files.provider) {
				const {records, total} = await files.provider.list(this.folderId, this.limit);
				// another entity can be loaded by now
				if (this.folderId === folderId) {
					this.setFiles(records, total);
				}
			} else {
				const response = await folderApi.post("list", {
					folder_id: this.folderId,
					limit: this.limit,
					noHandler: true
				});
				this.setFiles(response.results, response.total);
			}
		} catch (e: any) {
			if (this.folderId !== folderId) {
				return;
			}
			if (files.provider) {
				// the folder is gone, so the next upload makes a new one
				this.folderId = undefined;
			}
			this.setFiles([], 0, e.message);
			this.browseBtn.text = t("Create folder", "legacy", "files");
		} finally {
			this.unmask();
		}
	}

	private setFiles(records: FilesPanelRecord[], total: number, error?: string) {
		this.table.store.loadData(records, false);

		this.total = total;
		this.badgeCmp.text = total.toString();
		this.updateBadge();

		if (total) {
			this.browseBtn.text = t("Browse {total} files", "legacy", "files").replace("{total}", total.toString());
		}

		this.table.hidden = !total;
		this.emptyCmp.hidden = !!total;
		this.emptyCmp.el.classList.toggle("danger", !!error);
		this.emptyCmp.el.classList.toggle("files-dropzone", !error && this.mayWrite());
		this.emptyCmp.text = error ?? (this.mayWrite() ? t("Drop files here") : t("No items found"));
	}

	private async browse() {
		if (!this.entity) {
			return;
		}
		try {
			// reload when the file browser closes, the folder might have been created or changed
			const folderId = await browseEntityFolder(this.entityName, this.entity.id);
			void this.load(folderId);
		} catch (e) {
			void Window.error(e);
		}
	}

	/**
	 * Make a document from a template in the folder of the entity
	 */
	private async newDocument() {
		const entity = this.entity;
		if (!entity) {
			return;
		}
		try {
			const folderId = await checkEntityFolder(this.entityName, entity.id);
			await files.newDocument(this.entityName, entity.id);
			// another entity can be loaded by now
			if (this.entity?.id === entity.id) {
				void this.load(folderId);
			}
		} catch (e) {
			void Window.error(e);
		}
	}

	private open(record: FilesPanelRecord) {
		if (files.provider) {
			if (record.extension == "folder") {
				// the folder can have changed when the user closes it
				void files.provider.openFolder(this.folderId!, record.id).then(() => this.reload());
			} else if (record.item) {
				void fileHandlers.openWith(record.item, record.target);
			}
		} else if (record.extension == "folder") {
			files.openFolder(this.folderId!, record.id);
		} else if (modules.isAvailable("legacy", "files")) {
			files.openFile(record.id);
		} else {
			this.download(record);
		}
	}

	private download(record: FilesPanelRecord) {
		files.download(record.id);
	}

	private showProperties(record: FilesPanelRecord) {
		if (files.provider) {
			void files.provider.showProperties(record.id).then(() => this.reload());
		} else if (record.extension == "folder") {
			files.showFolderProperties(record.id);
		} else {
			files.showFileProperties(record.id);
		}
	}

	private async delete(record: FilesPanelRecord) {
		if (files.provider) {
			await files.provider.remove(record.id);
			void this.reload();
			return;
		}
		if (!await Window.confirm(t("Are you sure you want to delete the selected item?"))) {
			return;
		}

		this.mask();
		try {
			await (record.extension == "folder" ? folderApi : fileApi).post("delete", {id: record.id});
		} catch (e) {
			void Window.error(e);
		} finally {
			this.unmask();
		}

		void this.reload();
	}

	/**
	 * Upload files to the folder of the entity. The folder is created when it doesn't exist.
	 *
	 * @param localFiles
	 */
	public async upload(localFiles: File[]) {
		if (!localFiles.length || !this.entity) {
			return;
		}
		if (files.provider) {
			return this.uploadTo(files.provider, localFiles);
		}

		try {
			const blobs = await client.uploadMultiple(localFiles);

			if (!this.folderId) {
				this.folderId = await checkEntityFolder(this.entityName, this.entity.id);
			}

			const params: Record<string, string | number> = {
				upload: 1,
				destination_folder_id: this.folderId,
				blobs: JSON.stringify(blobs.map(b => ({id: b.id, name: b.name})))
			};

			// the server asks for every file that exists until the user chooses "Yes to all", "No to all" or cancels
			let overwrite: OverwriteChoice | undefined;
			let response;
			do {
				this.mask();
				try {
					response = await folderApi.post("processUploadQueue", params);
				} finally {
					this.unmask();
				}

				if (response.fileExists) {
					overwrite = await this.askOverwrite(response.fileExists);
					params.overwrite = overwrite;
				}
			} while (response.fileExists && overwrite != "cancel");

		} catch (e: any) {
			// the user cancelled the upload, the notifier already says so
			if (e?.name !== "AbortError") {
				void Window.error(e);
			}
		}

		void this.reload();
	}

	private async uploadTo(provider: FilesProvider, source: File[] | DataTransfer) {
		const entityId = this.entity!.id;
		let folderId = this.folderId;
		try {
			await provider.upload(source, async () => folderId ??= await checkEntityFolder(this.entityName, entityId));
		} catch (e) {
			void Window.error(e);
		}
		// another entity can be loaded by now
		if (this.entity?.id === entityId) {
			void this.load(folderId);
		}
	}

	private askOverwrite(fileName: string): Promise<OverwriteChoice> {
		return new Promise(resolve => {
			let choice: OverwriteChoice = "cancel";

			const answer = (c: OverwriteChoice) => {
				choice = c;
				w.close();
			}

			const w = win({
					title: t("File exists"),
					width: 500,
					modal: true,
					listeners: {
						close: () => resolve(choice)
					}
				},
				comp({
					cls: "pad",
					text: t("Do you wish to overwrite the file '{file}'?").replace("{file}", fileName)
				}),
				tbar({},
					"->",
					btn({text: t("Yes"), handler: () => answer("yes")}),
					btn({text: t("Yes to all"), handler: () => answer("yestoall")}),
					btn({text: t("No"), handler: () => answer("no")}),
					btn({text: t("No to all"), handler: () => answer("notoall")}),
					btn({text: t("Cancel"), handler: () => answer("cancel")})
				)
			);

			w.show();
		});
	}
}

/**
 * Create a {@link FilesDetailPanel}
 *
 * @param config
 */
export const filesdetailpanel = (config: Config<FilesDetailPanel> & { entityName: string }) => createComponent(new FilesDetailPanel(config.entityName), config);
