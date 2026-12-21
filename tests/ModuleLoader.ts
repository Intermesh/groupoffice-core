import {expect} from "chai";
import {describe} from "mocha";
import {t, translate} from "@intermesh/goui";
import {importModules} from "../script/ModuleLoader.js";

describe("importModules()", () => {

	const lang = {
		core: {core: {"Shared": "Gedeeld (core)"}},
		test: {
			first: {"Mail domains": "E-maildomeinen"},
			second: {"Mail domains": "Maildomeinen van second", "Thread": "Gesprek"}
		},
		legacy: {old: {"Link to": "Koppelen aan"}}
	};

	const entries = [
		{package: "test", name: "first", entry: "@test/first"},
		{package: "test", name: "second", entry: "@test/second"},
		{package: "test", name: "untranslated", entry: "@test/untranslated"},
		{package: null, name: "old", entry: "@test/old"}
	];

	before(() => {
		translate.load(lang.core.core, "core", "core");
	});

	/**
	 * What a script translates when it's evaluated, like the config it passes to modules.register()
	 */
	async function evaluate(): Promise<Record<string, string[]>> {
		const translated: Record<string, string[]> = {};
		await importModules(entries, lang, async entry => {
			// a script is evaluated after it's downloaded, so the others have been asked for by now
			await new Promise(resolve => setTimeout(resolve, entry == "@test/first" ? 5 : 0));
			translated[entry] = [t("Mail domains"), t("Thread"), t("Link to"), t("Shared")];
		});
		return translated;
	}

	it("Translates what a script translates when it's evaluated with the translations of its own module", async () => {
		const translated = await evaluate();
		expect(translated["@test/first"]).to.deep.equal(["E-maildomeinen", "Thread", "Link to", "Gedeeld (core)"]);
		expect(translated["@test/second"]).to.deep.equal(["Maildomeinen van second", "Gesprek", "Link to", "Gedeeld (core)"]);
	});

	it("Doesn't translate a module without translations with those of the module before it", async () => {
		const translated = await evaluate();
		expect(translated["@test/untranslated"]).to.deep.equal(["Mail domains", "Thread", "Link to", "Gedeeld (core)"]);
	});

	it("Uses the translations of the legacy package for a module without a package", async () => {
		const translated = await evaluate();
		expect(translated["@test/old"][2]).to.equal("Koppelen aan");
	});

	it("Evaluates the scripts in order, but starts downloading them all first", async () => {
		const events: string[] = [];
		await importModules(entries, lang,
			async entry => { events.push("load " + entry); },
			entry => events.push("preload " + entry));
		expect(events).to.deep.equal([
			"preload @test/first", "preload @test/second", "preload @test/untranslated", "preload @test/old",
			"load @test/first", "load @test/second", "load @test/untranslated", "load @test/old"
		]);
	});

	it("Loads the other modules when one fails, and makes core the default again", async () => {
		const loaded: string[] = [];
		const error = console.error;
		console.error = () => {};
		try {
			await importModules(entries, lang, async entry => {
				if (entry == "@test/second") {
					throw new Error("Broken script");
				}
				loaded.push(entry);
			});
		} finally {
			console.error = error;
		}
		expect(loaded).to.deep.equal(["@test/first", "@test/untranslated", "@test/old"]);
		expect(t("Mail domains")).to.equal("Mail domains");
		expect(t("Shared")).to.equal("Gedeeld (core)");
	});
});
