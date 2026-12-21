import {expect} from "chai";
import {describe} from "mocha";
import {State} from "@intermesh/goui";
import {FormDraft} from "../../script/components/FormDraft.js";

describe("FormDraft class", () => {

	beforeEach(() => {
		State.prefix = "1";
	});

	afterEach(() => {
		FormDraft.saving = true;
		State.prefix = "";
		localStorage.clear();
	});

	describe("save() and get()", () => {
		it("Stores the values per entity and id", () => {
			new FormDraft("Note", "5").save({name: "Shopping"}, "2026-12-17T10:00:00+00:00");
			new FormDraft("Note").save({name: "New"});

			const draft = new FormDraft("Note", "5").get()!;
			expect(draft.values).to.deep.equal({name: "Shopping"});
			expect(draft.modifiedAt).to.equal("2026-12-17T10:00:00+00:00");
			expect(new FormDraft("Note").get()!.values).to.deep.equal({name: "New"});
			expect(new FormDraft("Note", "6").get()).to.equal(undefined);
			expect(new FormDraft("Contact", "5").get()).to.equal(undefined);
		});

		it("Doesn't give the draft of another user", () => {
			new FormDraft("Note", "5").save({name: "Secret"});

			State.prefix = "2";
			expect(new FormDraft("Note", "5").get()).to.equal(undefined);
		});

		it("Removes an expired draft", () => {
			State.get().setItem("draft-Note-5", {savedAt: Date.now() - FormDraft.maxAge - 1000, values: {name: "Old"}});

			expect(new FormDraft("Note", "5").get()).to.equal(undefined);
			expect(State.get().hasItem("draft-Note-5")).to.equal(false);
		});

		it("Returns false when the storage refuses the draft", () => {
			const setItem = localStorage.setItem;
			localStorage.setItem = () => {
				throw new Error("QuotaExceededError");
			};
			try {
				expect(new FormDraft("Note", "5").save({name: "Big"})).to.equal(false);
			} finally {
				localStorage.setItem = setItem;
			}
		});
	});

	describe("saving", () => {
		it("Stores nothing when saving is off", () => {
			FormDraft.saving = false;
			expect(new FormDraft("Note", "5").save({name: "After logout"})).to.equal(false);
			expect(new FormDraft("Note", "5").get()).to.equal(undefined);
		});
	});

	describe("remove()", () => {
		it("Removes the draft", () => {
			const draft = new FormDraft("Note", "5");
			draft.save({name: "Shopping"});
			draft.remove();
			expect(draft.get()).to.equal(undefined);
		});
	});

	describe("removeAll()", () => {
		it("Removes all drafts of the current user only", () => {
			new FormDraft("Note", "5").save({name: "A"});
			new FormDraft("Note").save({name: "B"});
			State.get().setItem("grid", {columns: []});

			State.prefix = "2";
			new FormDraft("Note", "5").save({name: "C"});

			State.prefix = "1";
			FormDraft.removeAll();

			expect(State.get().ids("draft-")).to.deep.equal([]);
			expect(State.get().hasItem("grid")).to.equal(true);

			State.prefix = "2";
			expect(new FormDraft("Note", "5").get()!.values).to.deep.equal({name: "C"});
		});
	});

	describe("removeExpired()", () => {
		it("Removes the expired drafts of all users and keeps other state", () => {
			const old = Date.now() - FormDraft.maxAge - 1000;
			State.get().setItem("draft-Note-5", {savedAt: old, values: {}});
			State.get().setItem("draft-Note-6", {savedAt: Date.now(), values: {}});
			State.get().setItem("grid", {savedAt: old});
			State.prefix = "2";
			State.get().setItem("draft-Note-5", {savedAt: old, values: {}});

			FormDraft.removeExpired();

			expect(State.get().hasItem("draft-Note-5")).to.equal(false);
			State.prefix = "1";
			expect(State.get().hasItem("draft-Note-5")).to.equal(false);
			expect(State.get().hasItem("draft-Note-6")).to.equal(true);
			expect(State.get().hasItem("grid")).to.equal(true);
		});
	});
});
