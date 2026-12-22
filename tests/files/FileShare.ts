import {expect} from "chai";
import {describe} from "mocha";
import {FileShare, FileShareItem} from "../../script/files/FileShare.js";

const file: FileShareItem = {id: "1", name: "report.pdf", isFolder: false, blobId: "abc", mayWrite: false};
const doc: FileShareItem = {id: "2", name: "letter.docx", isFolder: false, blobId: "def", mayWrite: true};
const folder: FileShareItem = {id: "3", name: "Reports", isFolder: true, mayWrite: true};

describe("FileShare", () => {
	let share: FileShare;
	let shared: [string, FileShareItem[]][];

	beforeEach(() => {
		shared = [];
		share = new FileShare();
		share.register({
			id: "email", name: "Email files", icon: "mail",
			supports: items => items.every(i => !i.isFolder),
			share: items => void shared.push(["email", items])
		});
		share.register({
			id: "invite", name: "Invite guests", icon: "person_add",
			supports: items => items.length === 1 && items[0].mayWrite && !items[0].isFolder,
			share: items => void shared.push(["invite", items])
		});
	});

	const ids = (...items: FileShareItem[]) => share.supporting(items).map(o => o.id);

	it("Gives the options that support all of the items", () => {
		expect(ids(doc)).to.deep.equal(["email", "invite"]);
		expect(ids(file)).to.deep.equal(["email"]);
		expect(ids(file, doc)).to.deep.equal(["email"]);
		expect(ids(file, folder)).to.deep.equal([]);
	});

	it("Has no options without items", () => {
		expect(ids()).to.deep.equal([]);
	});

	it("Shares all of the items", () => {
		const [button] = share.buttons([file, doc]);
		expect(button.text).to.equal("Email files");
		button.handler!(button);
		expect(shared).to.deep.equal([["email", [file, doc]]]);
	});

	it("Replaces an option that registers again", () => {
		share.register({id: "email", name: "Other", icon: "mail", supports: () => true, share: () => {}});
		expect(share.supporting([folder]).map(o => o.name)).to.deep.equal(["Other"]);
	});
});
