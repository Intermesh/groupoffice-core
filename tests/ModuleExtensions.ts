import {expect} from "chai";
import {describe} from "mocha";
import {mergeModuleConfig} from "../script/ModuleExtensions.js";

describe("mergeModuleConfig()", () => {

	it("Adds the entities and extensions of a second registration", () => {
		const goui: Record<string, any> = {package: "legacy", name: "mail", extensions: {"test/actions": ["link"]}};
		const extjs = {package: "legacy", name: "mail", title: "Mail", entities: [{name: "LinkedEmail"}], extensions: {"test/actions": ["save"], "test/other": ["x"]}};
		expect(mergeModuleConfig(goui, extjs)).to.deep.equal([]);
		expect(goui.entities).to.deep.equal([{name: "LinkedEmail"}]);
		expect(goui.title).to.equal("Mail");
		expect(goui.extensions).to.deep.equal({"test/actions": ["link", "save"], "test/other": ["x"]});
	});

	it("Keeps what the first registration set and tells what conflicts", () => {
		const init = () => {};
		const first: Record<string, any> = {package: "legacy", name: "mail", title: "First", init};
		expect(mergeModuleConfig(first, {package: "legacy", name: "mail", title: "Second", init})).to.deep.equal(["title"]);
		expect(first.title).to.equal("First");
	});
});
