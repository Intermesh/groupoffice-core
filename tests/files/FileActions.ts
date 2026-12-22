import {expect} from "chai";
import {describe} from "mocha";
import {FileActionItem, FileActions} from "../../script/files/FileActions.js";

const doc: FileActionItem = {id: "2", name: "letter.docx", isFolder: false, blobId: "def", mayWrite: false, mayAddToFolder: true};
const elsewhere: FileActionItem = {...doc, id: "3", mayAddToFolder: false};

describe("FileActions", () => {
	let actions: FileActions, log: string[];

	beforeEach(() => {
		log = [];
		actions = new FileActions();
		actions.afterRun = () => log.push("after");
		actions.register({
			id: "save", name: "Save as PDF", icon: "picture_as_pdf",
			supports: items => items.length === 1 && items[0].mayAddToFolder,
			run: async ([item]) => {
				await Promise.resolve();
				log.push(item.id);
			}
		});
	});

	it("Gives the actions that support the items", () => {
		expect(actions.buttons([doc]).map(b => b.text)).to.deep.equal(["Save as PDF"]);
		expect(actions.buttons([elsewhere])).to.deep.equal([]);
		expect(actions.buttons([doc, doc])).to.deep.equal([]);
	});

	it("Tells the files module when the action is done", async () => {
		const [button] = actions.buttons([doc]);
		await button.handler!(button);
		expect(log).to.deep.equal(["2", "after"]);
	});
});
