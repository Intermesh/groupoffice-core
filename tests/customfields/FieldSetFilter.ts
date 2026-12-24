import {expect} from "chai";
import {describe} from "mocha";
import {matchesFieldSetFilter} from "../../script/customfields/FieldSetFilter.js";

describe("matchesFieldSetFilter()", () => {
	const file = {"@type": "File", parentId: "12"};

	it("matches without a filter, which PHP sends as an array", () => {
		expect(matchesFieldSetFilter({}, file)).to.equal(true);
		expect(matchesFieldSetFilter({filter: [] as any}, file)).to.equal(true);
	});

	it("matches the value of the entity", () => {
		expect(matchesFieldSetFilter({filter: {"@type": "File"}}, file)).to.equal(true);
		expect(matchesFieldSetFilter({filter: {"@type": "Directory"}}, file)).to.equal(false);
	});

	it("matches one of the values, also when an ID is a number", () => {
		expect(matchesFieldSetFilter({filter: {parentId: [11, 12]}}, file)).to.equal(true);
		expect(matchesFieldSetFilter({filter: {parentId: [11]}}, file)).to.equal(false);
	});

	it("only checks the given properties", () => {
		const filter = {"@type": "File", parentId: [11]};
		expect(matchesFieldSetFilter({filter}, file)).to.equal(false);
		expect(matchesFieldSetFilter({filter}, file, ["@type"])).to.equal(true);
	});
});
