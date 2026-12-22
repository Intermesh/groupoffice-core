import {expect} from "chai";
import {describe} from "mocha";
import {comp} from "@intermesh/goui";
import {FilePreviewPanel, FilePreviews} from "../../script/files/FilePreviews.js";

const text = (panel: FilePreviewPanel) => [...panel.items].map(i => i.text);

describe("FilePreviews", () => {
	let previews: FilePreviews, panel: FilePreviewPanel, made: string[], finish: Record<string, () => void>;

	beforeEach(() => {
		made = [];
		finish = {};
		previews = new FilePreviews([{id: "builtin", supports: i => i.name !== "none", create: i => comp({text: "builtin " + i.name})}]);
		panel = new FilePreviewPanel(previews, 0);
	});

	const registerSlow = () => previews.register({
		id: "slow", supports: i => i.name.startsWith("slow"),
		create: i => new Promise(resolve => {
			made.push(i.name);
			finish[i.name] = () => resolve(comp({text: i.name}));
		})
	});
	const tick = () => new Promise(resolve => setTimeout(resolve, 5));

	it("Prefers the previews of modules, and tries the next when one fails", async () => {
		previews.register({id: "a", supports: () => true, create: () => { throw new Error("damaged"); }});
		previews.register({id: "b", supports: () => true, create: () => undefined});
		await panel.showFile({name: "x", blobId: "1"});
		expect(text(panel)).to.deep.equal(["builtin x"]);
		expect(panel.hidden).to.equal(false);
	});

	it("Shows only the last file", async () => {
		registerSlow();
		const first = panel.showFile({name: "slow1", blobId: "1"});
		await tick();
		const second = panel.showFile({name: "slow2", blobId: "2"});
		await tick();
		finish.slow2();
		await second;
		finish.slow1();
		await first;
		expect(text(panel)).to.deep.equal(["slow2"]);
	});

	it("Replaces the preview, and is hidden without one", async () => {
		await panel.showFile({name: "x", blobId: "1"});
		await panel.showFile({name: "y", blobId: "2"});
		expect(text(panel)).to.deep.equal(["builtin y"]);
		await panel.showFile({name: "none", blobId: "3"});
		expect(text(panel)).to.deep.equal([]);
		expect(panel.hidden).to.equal(true);
	});

	it("Makes none of a file that's passed at once, and doesn't make the same one again", async () => {
		registerSlow();
		const first = panel.showFile({name: "slow1", blobId: "1"});
		const second = panel.showFile({name: "slow2", blobId: "2"});
		await tick();
		finish.slow2();
		await Promise.all([first, second]);
		const shown = panel.items.get(0);
		await panel.showFile({name: "slow2", blobId: "2"});
		expect(made).to.deep.equal(["slow2"]);
		expect(panel.items.get(0)).to.equal(shown);
	});
});
