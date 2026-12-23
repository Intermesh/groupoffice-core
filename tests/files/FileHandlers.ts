import {expect} from "chai";
import {describe} from "mocha";
import {Button, Menu} from "@intermesh/goui";
import {fileExtension, FileHandler, FileHandlerItem, FileHandlers, FileHandlerTarget, countVObjects, isViewableImage, viewableImages} from "../../script/files/FileHandlers.js";

const docx: FileHandlerItem = {name: "Report.DOCX", blobId: "abc"};
const pdf: FileHandlerItem = {name: "report.pdf", blobId: "def", mediaType: "application/pdf"};

describe("FileHandlers", () => {

	let handlers: FileHandlers;
	let opened: { id: string, item: FileHandlerItem, target?: FileHandlerTarget }[];

	const handler = (id: string, extensions: string[], config: Partial<FileHandler> = {}): FileHandler => ({
		id,
		name: id,
		icon: "edit_document",
		supports: item => extensions.includes(fileExtension(item.name)),
		open: (item, target) => {
			opened.push({id, item, target});
		},
		...config
	});

	beforeEach(() => {
		handlers = new FileHandlers([
			handler("browser", [], {supports: () => true}),
			handler("download", [], {supports: () => true})
		]);
		opened = [];
	});

	describe("fileExtension()", () => {
		it("Returns the extension in lower case", () => {
			expect(fileExtension("Report.final.DOCX")).to.equal("docx");
		});

		it("Is empty for a name without extension", () => {
			expect(fileExtension("README")).to.equal("");
		});
	});

	describe("supporting()", () => {
		it("Always has the built-in handlers", () => {
			expect(handlers.supporting({name: "unknown", blobId: "x"}).map(h => h.id)).to.deep.equal(["browser", "download"]);
		});

		it("Opens in the browser when the handlers of modules say they aren't the default", () => {
			handlers.register(handler("desktop", ["pdf"], {isDefault: () => false}));
			expect(handlers.defaultFor(pdf).id).to.equal("browser");
		});

		it("Lists a handler that needs a file only for an item with a target", () => {
			handlers.register(handler("desktop", [], {supports: (_item, target) => !!target, isDefault: () => true}));
			const target = {fileId: 1, name: docx.name, mayWrite: true};

			expect(handlers.supporting(docx).map(h => h.id)).to.deep.equal(["browser", "download"]);
			expect(handlers.defaultFor(docx).id).to.equal("browser");
			expect(handlers.supporting(docx, target).map(h => h.id)).to.deep.equal(["desktop", "browser", "download"]);
			expect(handlers.defaultFor(docx, target).id).to.equal("desktop");

			// also when the user chose it
			handlers.defaults = {get: () => "desktop"};
			expect(handlers.defaultFor(docx).id).to.equal("browser");

			const ids = (m: Menu) => m.items.getArray().map(i => i.itemId);
			expect(ids(handlers.openWithMenu(docx))).not.to.include("desktop");
			expect(ids(handlers.openWithMenu(docx, target))).to.include("desktop");
		});

		it("Lists only the handlers that support the item, modules first", () => {
			handlers.register(handler("office", ["docx"]));
			handlers.register(handler("pdfeditor", ["pdf"]));

			expect(handlers.supporting(docx).map(h => h.id)).to.deep.equal(["office", "browser", "download"]);
			expect(handlers.supporting(pdf).map(h => h.id)).to.deep.equal(["pdfeditor", "browser", "download"]);
		});

		it("Replaces a handler that registers again", () => {
			handlers.register(handler("office", ["docx"]));
			handlers.register(handler("office", ["pdf"]));

			expect(handlers.supporting(docx).map(h => h.id)).to.deep.equal(["browser", "download"]);
			expect(handlers.supporting(pdf).map(h => h.id)).to.deep.equal(["office", "browser", "download"]);
		});
	});

	describe("defaultFor()", () => {
		it("Falls back to the browser", () => {
			expect(handlers.defaultFor(pdf).id).to.equal("browser");
		});

		it("Takes the first handler that supports the item", () => {
			handlers.register(handler("office", ["docx"]));
			handlers.register(handler("other", ["docx"]));
			expect(handlers.defaultFor(docx).id).to.equal("office");
		});

		it("Prefers a handler that says it's the default", () => {
			handlers.register(handler("viewer", ["docx", "pdf"]));
			handlers.register(handler("office", ["docx", "pdf"], {isDefault: item => fileExtension(item.name) == "docx"}));

			expect(handlers.defaultFor(docx).id).to.equal("office");
			expect(handlers.defaultFor(pdf).id).to.equal("viewer");
		});

		it("Picks the user's default for the extension", () => {
			handlers.register(handler("office", ["docx"], {isDefault: () => true}));
			handlers.defaults = {get: extension => extension == "docx" ? "download" : undefined};

			expect(handlers.defaultFor(docx).id).to.equal("download");
		});

		it("Ignores a user default that doesn't support the item or isn't registered", () => {
			handlers.register(handler("office", ["docx"]));
			handlers.register(handler("pdfeditor", ["pdf"]));

			handlers.defaults = {get: () => "pdfeditor"};
			expect(handlers.defaultFor(docx).id).to.equal("office");

			handlers.defaults = {get: () => "gone"};
			expect(handlers.defaultFor(docx).id).to.equal("office");
		});
	});

	describe("openWith()", () => {
		it("Opens the default handler read-only without a target", async () => {
			handlers.register(handler("office", ["docx"]));
			await handlers.openWith(docx);
			expect(opened).to.deep.equal([{id: "office", item: docx, target: undefined}]);
		});

		it("Passes the target to the handler", async () => {
			const target = {fileId: 5, name: "Report.DOCX", mayWrite: true};
			handlers.register(handler("office", ["docx"]));
			await handlers.openWith(docx, target);
			expect(opened[0].target).to.equal(target);
		});
	});

	describe("openWithMenu()", () => {
		it("Has a button for every handler that supports the item", () => {
			handlers.register(handler("office", ["docx"]));
			handlers.register(handler("pdfeditor", ["pdf"]));

			const m = handlers.openWithMenu(docx);
			expect(m.items.getArray().map(i => i.itemId)).to.deep.equal(["office", "browser", "download"]);
		});

		it("Opens the item and the target with the handler of the button", () => {
			const target = {fileId: 5, name: "Report.DOCX", mayWrite: true};
			handlers.register(handler("office", ["docx"]));

			const m = handlers.openWithMenu(docx, target);
			(m.findChild("office") as Button).handler!(m.findChild("office") as Button, new MouseEvent("click"));

			expect(opened).to.deep.equal([{id: "office", item: docx, target}]);
		});
	});

	describe("openWithMenu() for a table row", () => {
		it("Takes the item and target when it shows, with the handlers that registered meanwhile", () => {
			let item: FileHandlerItem | undefined;
			const target = {fileId: 5, name: "report.pdf", mayWrite: false};
			const m = handlers.openWithMenu(() => item, () => item && target);
			expect(m.items.count()).to.equal(0);

			handlers.register(handler("pdfeditor", ["pdf"]));
			item = {name: "report.pdf"};
			m.fire("beforeshow", {});
			expect(m.items.getArray().map(i => i.itemId)).to.deep.equal(["pdfeditor", "browser", "download"]);

			const b = m.findChild("pdfeditor") as Button;
			b.handler!(b, new MouseEvent("click"));
			expect(opened).to.deep.equal([{id: "pdfeditor", item, target}]);

			item = docx;
			m.fire("beforeshow", {});
			expect(m.items.getArray().map(i => i.itemId)).to.deep.equal(["browser", "download"]);
		});

		it("Waits for a target that the server makes, and ignores the one of an earlier row", async () => {
			const ids = () => m.items.getArray().map(i => i.itemId),
				resolvers: ((target: FileHandlerTarget) => void)[] = [];
			let item: FileHandlerItem | undefined;
			const m = handlers.openWithMenu(() => item, () => new Promise<FileHandlerTarget>(resolve => resolvers.push(resolve)));
			expect(resolvers.length).to.equal(0);

			item = pdf;
			m.fire("beforeshow", {});
			item = docx;
			m.fire("beforeshow", {});
			expect(ids()).to.deep.equal(["loading"]);

			resolvers[0]({fileId: 1, name: "report.pdf", mayWrite: true});
			await new Promise(resolve => setTimeout(resolve));
			expect(ids()).to.deep.equal(["loading"]);

			const target = {fileId: 2, name: "Report.DOCX", mayWrite: true};
			resolvers[1](target);
			await new Promise(resolve => setTimeout(resolve));
			expect(ids()).to.deep.equal(["browser", "download"]);
			const b = m.findChild("browser") as Button;
			b.handler!(b, new MouseEvent("click"));
			expect(opened).to.deep.equal([{id: "browser", item: docx, target}]);
		});
	});

	describe("isViewableImage", () => {
		it("Goes by the type of the item", () => {
			expect(isViewableImage({name: "scan", mediaType: "image/png"})).to.be.true;
		});

		it("Goes by the extension without an image type, as blobs often have a general type", () => {
			expect(isViewableImage({name: "scan.png", mediaType: "application/octet-stream"})).to.be.true;
			expect(isViewableImage({name: "Photo.JPG"})).to.be.true;
			expect(isViewableImage({name: "letter.docx"})).to.be.false;
			expect(isViewableImage({name: "png"})).to.be.false;
		});

		it("Refuses SVG, which the server only sends as a download", () => {
			expect(isViewableImage({name: "logo.svg"})).to.be.false;
			expect(isViewableImage({name: "logo", mediaType: "image/svg+xml"})).to.be.false;
		});
	});

	describe("countVObjects", () => {
		const card = (name: string, uid?: string) => "BEGIN:VCARD\r\nVERSION:3.0\r\n" + (uid ? "UID:" + uid + "\r\n" : "") + "FN:" + name + "\r\nEND:VCARD\r\n";
		const event = (uid: string, extra = "") => "BEGIN:VEVENT\r\nUID:" + uid + "\r\nSUMMARY:Meeting\r\n" + extra + "END:VEVENT\r\n";
		const calendar = (...events: string[]) => "BEGIN:VCALENDAR\r\nVERSION:2.0\r\n" + events.join("") + "END:VCALENDAR\r\n";

		it("Counts the cards of a vCard file, with or without UID", () => {
			expect(countVObjects(card("John"), "VCARD")).to.equal(1);
			expect(countVObjects(card("John") + card("Jane") + card("Joe", "u1"), "VCARD")).to.equal(3);
			expect(countVObjects("", "VCARD")).to.equal(0);
			expect(countVObjects("not a vcard", "VCARD")).to.equal(0);
		});

		it("Takes any line ending and case", () => {
			expect(countVObjects("begin:vcard\nFN:John\nend:vcard\nBEGIN:VCARD\nFN:Jane\nEND:VCARD", "VCARD")).to.equal(2);
		});

		it("Counts an event with its changed occurrences as one", () => {
			expect(countVObjects(calendar(event("a"), event("a", "RECURRENCE-ID:20270101T100000Z\r\n")), "VEVENT")).to.equal(1);
			expect(countVObjects(calendar(event("a"), event("b")), "VEVENT")).to.equal(2);
		});

		it("Doesn't count the alarm or other components, nor a UID inside them", () => {
			const alarm = "BEGIN:VALARM\r\nUID:alarm-1\r\nACTION:DISPLAY\r\nEND:VALARM\r\n";
			const text = calendar("BEGIN:VTIMEZONE\r\nTZID:Europe/Amsterdam\r\nEND:VTIMEZONE\r\n", event("a", alarm), event("a", alarm));
			expect(countVObjects(text, "VEVENT")).to.equal(1);
			expect(countVObjects(text, "VTODO")).to.equal(0);
		});

		it("Reads a folded UID", () => {
			expect(countVObjects(calendar(event("long-\r\n uid"), event("long-uid")), "VEVENT")).to.equal(1);
		});
	});

	describe("viewableImages", () => {
		const a = {name: "a.png", blobId: "1"}, text = {name: "notes.txt", blobId: "2"}, b = {name: "b.jpg", blobId: "3"},
			svg = {name: "logo.svg", blobId: "4"}, noBlob = {name: "c.png"};

		it("Gives only the item without siblings", () => {
			expect(viewableImages(a)).to.deep.equal({images: [a], index: 0});
		});

		it("Gives the viewable images among the siblings, in their order, with the index of the item", () => {
			const item = {...b, siblings: [a, text, b, svg, noBlob]};
			const {images, index} = viewableImages(item);
			expect(images.map(i => i.name)).to.deep.equal(["a.png", "b.jpg"]);
			expect(index).to.equal(1);
		});

		it("Gives only the item when it isn't among its siblings", () => {
			const item = {...b, siblings: [a, text]};
			expect(viewableImages(item)).to.deep.equal({images: [item], index: 0});
		});
	});

	describe("Default program", () => {
		let saved: Record<string, string>;

		const click = (m: Menu, itemId: string) => {
			const b = m.findChild(itemId) as Button;
			b.handler!(b, new MouseEvent("click"));
		};
		const defaultMenu = (item: FileHandlerItem) => (handlers.openWithMenu(item).findChild("default") as Button | undefined)?.menu;

		beforeEach(() => {
			saved = {};
			handlers.register(handler("office", ["docx"]));
			handlers.defaults = {
				get: extension => saved[extension],
				set: async (extension, handlerId) => {
					if (handlerId) {
						saved[extension] = handlerId;
					} else {
						delete saved[extension];
					}
				}
			};
		});

		it("Isn't offered when defaults can't be saved", () => {
			handlers.defaults = {get: () => undefined};
			expect(defaultMenu(docx)).to.be.undefined;

			handlers.defaults = undefined;
			expect(defaultMenu(docx)).to.be.undefined;
		});

		it("Isn't offered for a file without extension", () => {
			expect(defaultMenu({name: "README", blobId: "x"})).to.be.undefined;
		});

		it("Lists the handlers that support the item, with \"Automatic\" checked without a default", () => {
			const m = defaultMenu(docx)!;
			expect(m.items.getArray().filter(i => i.itemId).map(i => i.itemId)).to.deep.equal(["office", "browser", "download", "automatic"]);
			expect((m.findChild("automatic") as Button).icon).to.equal("check");
			expect((m.findChild("office") as Button).icon).to.be.undefined;
		});

		it("Saves the default for the extension, which then opens the file", async () => {
			click(defaultMenu(docx)!, "download");
			expect(saved).to.deep.equal({docx: "download"});

			expect((defaultMenu(docx)!.findChild("download") as Button).icon).to.equal("check");
			expect((defaultMenu(docx)!.findChild("automatic") as Button).icon).to.be.undefined;

			await handlers.openWith(docx);
			expect(opened[0].id).to.equal("download");
		});

		it("Removes the default with \"Automatic\"", () => {
			saved.docx = "download";
			click(defaultMenu(docx)!, "automatic");
			expect(saved).to.deep.equal({});
			expect(handlers.defaultFor(docx).id).to.equal("office");
		});
	});

	describe("saveAs", () => {
		const target = {fileId: 5, name: "Report (1).DOCX", mayWrite: true};
		const click = (m: Menu, itemId: string) => {
			const b = m.findChild(itemId) as Button;
			b.handler!(b, new MouseEvent("click"));
		};

		it("Hides \"Save as\" without a provider", () => {
			expect(handlers.openWithMenu(docx).findChild("saveas")).to.be.undefined;
		});

		it("Shows \"Save as\" for an item without a target", () => {
			handlers.saveAs = async () => target;
			expect(handlers.openWithMenu(docx).findChild("saveas")).to.not.be.undefined;
			expect(handlers.openWithMenu(docx, target).findChild("saveas")).to.be.undefined;
		});

		it("Opens the saved file with the default handler", async () => {
			handlers.register(handler("office", ["docx"]));
			let saved: FileHandlerItem | undefined;
			handlers.saveAs = async item => {
				saved = item;
				return target;
			};

			click(handlers.openWithMenu(docx), "saveas");
			await new Promise(resolve => setTimeout(resolve));

			expect(saved).to.equal(docx);
			expect(opened).to.deep.equal([{id: "office", item: {...docx, name: target.name}, target}]);
		});

		it("Opens nothing when the user cancels", async () => {
			handlers.saveAs = async () => undefined;
			expect(await handlers.saveAsAndOpen(docx)).to.be.undefined;
			expect(opened).to.be.empty;
		});

		it("Does nothing without a provider", async () => {
			expect(await handlers.saveAsAndOpen(docx)).to.be.undefined;
			expect(opened).to.be.empty;
		});
	});
});
