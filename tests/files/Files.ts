import {expect} from "chai";
import {describe} from "mocha";
import {files} from "../../script/files/Files.js";

/**
 * A stand-in for an ExtJS window: listeners with on(), show() and hide()
 */
class FakeWindow {
	private listeners: Record<string, Function[]> = {};
	public shown = false;

	on(event: string, fn: Function) {
		(this.listeners[event] ??= []).push(fn);
	}

	show() {
		this.shown = true;
	}

	hide() {
		this.shown = false;
		const fns = this.listeners.hide ?? [];
		this.listeners.hide = [];
		fns.forEach(fn => fn());
	}

	destroy() {
	}
}

const record = (data: Record<string, any>) => ({data});

describe("Files facade", () => {

	let browser: any;
	let browserWindow: FakeWindow;
	let folderDialog: any;

	beforeEach(() => {
		browserWindow = new FakeWindow();
		browser = {
			handler: undefined as Function | undefined,
			blobs: false,
			selected: [] as any[],
			setFileClickHandler(fn: Function, _scope: any, blobs: boolean) {
				this.handler = fn;
				this.blobs = blobs;
			},
			getSelectedGridRecords() {
				return this.selected;
			},
			setFilesFilter(filter: string) {
				this.filter = filter;
			},
			setRootID(root: number, folder: number) {
				this.root = root;
				this.folder = folder;
			}
		};

		(globalThis as any).GO = {
			files: {
				createSelectFileBrowser() {
					(globalThis as any).GO.selectFileBrowser = browser;
					(globalThis as any).GO.selectFileBrowserWindow = browserWindow;
				},
				SelectFolderDialog: function (this: any, config: any) {
					const dlg = Object.assign(new FakeWindow(), config);
					dlg.loader = {baseParams: {} as Record<string, any>, on() {}};
					dlg.foldersTree = {getLoader: () => dlg.loader, getSelectionModel: () => ({select() {}})};
					folderDialog = dlg;
					return dlg;
				}
			}
		};
	});

	describe("pickFiles", () => {

		it("Resolves with the selected files without folders", async () => {
			const picked = files.pickFiles({rootFolderId: 5, extensions: "pdf"});
			expect(browserWindow.shown).to.be.true;
			expect(browser.root).to.equal(5);
			expect(browser.folder).to.equal(5);
			expect(browser.filter).to.equal("pdf");
			expect(browser.blobs).to.be.false;

			browser.selected = [
				record({id: "3", name: "a.pdf", path: "users/a/a.pdf", size: "10", extension: "pdf", type: "PDF"}),
				record({id: "4", name: "sub", path: "users/a/sub", size: "0", extension: "folder", type: "Folder"})
			];
			browser.handler(browser.selected[0]);

			const result = await picked;
			expect(result).to.deep.equal([{id: 3, name: "a.pdf", path: "users/a/a.pdf", size: 10, extension: "pdf", type: "PDF"}]);
			expect(browserWindow.shown).to.be.false;
		});

		it("Takes the name without the path of a search result", async () => {
			const picked = files.pickFiles();
			browser.handler(record({id: "3", name: "users/a/a.pdf", path: "users/a/a.pdf", size: "1", extension: "pdf", type: "PDF"}));
			expect((await picked)[0].name).to.equal("a.pdf");
		});

		it("Resolves with nothing when the user closes the dialog", async () => {
			const picked = files.pickFiles();
			browserWindow.hide();
			expect(await picked).to.deep.equal([]);
		});
	});

	describe("pickBlobs", () => {

		it("Resolves with the blobs of the picked files", async () => {
			const picked = files.pickBlobs();
			expect(browser.blobs).to.be.true;
			browser.handler([{blobId: "abc", name: "a.pdf"}]);
			expect(await picked).to.deep.equal([{blobId: "abc", name: "a.pdf"}]);
		});
	});

	describe("browseFolder", () => {

		it("Links new files to the entity until the file browser closes", async () => {
			const fb: any = {};
			const fileBrowserWin = new FakeWindow();
			Object.assign((globalThis as any).GO.files, {
				openFolder: (id: number) => {
					fb.folderId = id;
					return fb;
				},
				fileBrowserWin
			});

			let closed = false;
			const browsed = files.browseFolder(4, {name: "Contact", id: 9}).then(() => closed = true);
			expect(fb).to.deep.equal({folderId: 4, model_name: "Contact", model_id: 9});

			await Promise.resolve();
			expect(closed).to.be.false;

			fileBrowserWin.hide();
			await browsed;
			expect(fb.model_name).to.be.null;
			expect(fb.model_id).to.be.null;
		});
	});

	describe("pickFolder", () => {

		it("Resolves with the picked folder", async () => {
			const picked = files.pickFolder({rootFolderId: 2});
			expect(folderDialog.loader.baseParams.root_folder_id).to.equal(2);
			folderDialog.handler(folderDialog, "users/a", {attributes: {id: "7"}});
			folderDialog.hide();
			expect(await picked).to.deep.equal({id: 7, path: "users/a"});
		});

		it("Has no ID for a virtual folder", async () => {
			const picked = files.pickFolder();
			folderDialog.handler(folderDialog, "shared", {attributes: {id: "shared"}});
			folderDialog.hide();
			expect(await picked).to.deep.equal({id: undefined, path: "shared"});
		});

		it("Resolves with nothing when the user closes the dialog", async () => {
			const picked = files.pickFolder();
			folderDialog.hide();
			expect(await picked).to.be.undefined;
		});
	});

	describe("view", () => {

		it("Opens the file inline in a new tab", () => {
			(globalThis as any).GO.url = (route: string, params: Record<string, any>) => route + "?" + JSON.stringify(params);
			const open = window.open;
			let url: any;
			window.open = ((u: string) => {
				url = u;
				return null;
			}) as any;
			try {
				files.view(7, "report.pdf");
			} finally {
				window.open = open;
			}
			expect(url).to.equal('files/file/download?{"id":7,"inline":true}');
		});
	});
});
