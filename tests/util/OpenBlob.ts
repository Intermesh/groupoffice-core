import {expect} from "chai";
import {describe} from "mocha";
import {isImage, openBlob, openBlobServices} from "../../script/util/OpenBlob.js";
import {ImageWindow} from "../../script/components/ImageWindow.js";

describe("openBlob()", () => {
	const saved = {...openBlobServices};
	let calls: any[];

	beforeEach(() => {
		calls = [];
		Object.assign(openBlobServices, {
			inlineUrl: async (blobId: string) => "https://example.com/download.php?blob=" + blobId + "&inline=1",
			download: async (blob: any) => calls.push(["download", blob.blobId]),
			viewImages: (images: any[], index: number) => calls.push(["images", images.map(i => i.name), index]),
			viewMedia: (url: string, name: string) => calls.push(["media", url, name]),
			openTab: (url: string) => calls.push(["tab", url])
		});
	});

	afterEach(() => {
		Object.assign(openBlobServices, saved);
	});

	const files = [
		{blobId: "1", name: "report.pdf", type: "application/pdf"},
		{blobId: "2", name: "photo.jpg", type: "image/jpeg"},
		{blobId: "3", name: "voice.mp3", type: "audio/mpeg"},
		{blobId: "4", name: "scan.png", type: "image/png"},
		{blobId: "5", name: "data.xlsx", type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"},
		{blobId: "6", name: "logo.svg", type: "image/svg+xml"}
	];

	it("Shows an image in the viewer with the other images, in their order", async () => {
		expect(await openBlob(files[3], files)).to.equal("image");
		expect(calls).to.deep.equal([["images", ["photo.jpg", "scan.png"], 1]]);
	});

	it("Plays audio, opens PDF in the browser and downloads the rest, also SVG", async () => {
		expect(await openBlob(files[2], files)).to.equal("media");
		expect(await openBlob(files[0], files)).to.equal("browser");
		expect(await openBlob(files[4], files)).to.equal("download");
		expect(await openBlob(files[5], files)).to.equal("download");
		expect(calls).to.deep.equal([
			["media", "https://example.com/download.php?blob=3&inline=1", "voice.mp3"],
			["tab", "https://example.com/download.php?blob=1&inline=1"],
			["download", "5"],
			["download", "6"]
		]);
	});

	it("Knows images by their name when the type is generic", () => {
		expect(isImage({blobId: "1", name: "photo.JPG", type: "application/octet-stream"})).to.equal(true);
		expect(isImage({blobId: "1", name: "notes.txt", type: null})).to.equal(false);
	});
});

describe("ImageWindow", () => {
	it("Browses through the images with the buttons and the arrow keys", () => {
		let downloaded = 0;
		const win = new ImageWindow([
			{url: "https://example.com/1.jpg", name: "one.jpg", download: () => downloaded++},
			{url: "https://example.com/2.jpg", name: "two.jpg"}
		], 1);
		win.render(document.body);
		const img = win.el.querySelector("img")!;
		expect(img.getAttribute("src")).to.equal("https://example.com/2.jpg");
		expect(win.title).to.equal("two.jpg (2/2)");

		win.el.dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowLeft"}));
		expect(img.getAttribute("src")).to.equal("https://example.com/1.jpg");
		expect(win.title).to.equal("one.jpg (1/2)");

		win.el.dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowLeft"}));
		expect(win.title, "not before the first").to.equal("one.jpg (1/2)");
		win.remove();
	});
});
