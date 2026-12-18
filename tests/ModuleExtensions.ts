import {expect} from "chai";
import {describe} from "mocha";
import {collectExtensions} from "../script/ModuleExtensions.js";

describe("collectExtensions()", () => {

	const point = "test/extended/actions";

	const configs = [
		{package: "test", name: "adds", extensions: {[point]: ["a", "b"], "test/elsewhere": ["x"]}},
		{package: "test", name: "forbidden", extensions: {[point]: ["forbidden"]}},
		{package: "test", name: "nothing"},
		{package: "test", name: "other", extensions: {[point]: ["c"]}},
	];

	const available = (pkg: string, name: string) => name !== "forbidden";

	it("Gives the additions of the modules the user may use, in the order they registered", () => {
		expect(collectExtensions<string>(configs, point, available)).to.deep.equal(["a", "b", "c"]);
	});

	it("Gives only the additions to the point that is asked", () => {
		expect(collectExtensions<string>(configs, "test/elsewhere", available)).to.deep.equal(["x"]);
		expect(collectExtensions<string>(configs, "test/nothing", available)).to.deep.equal([]);
	});

	it("Asks only about modules that add to the point", () => {
		const asked: string[] = [];
		collectExtensions(configs, "test/elsewhere", (pkg, name) => { asked.push(name); return true; });
		expect(asked).to.deep.equal(["adds"]);
	});
});
