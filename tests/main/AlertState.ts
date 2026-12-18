import {expect} from "chai";
import {describe} from "mocha";
import {alertState} from "../../script/main/AlertState.js";

describe("alertState", () => {

	const now = new Date("2026-12-18T12:00:00Z");

	it("Is pending before the trigger time", () => {
		expect(alertState({triggerAt: "2026-12-18T12:00:01Z"}, now)).to.equal("pending");
	});

	it("Is pending when the trigger time is more than 24.8 days ahead", () => {
		expect(alertState({triggerAt: "2027-02-18T12:00:00Z", staleAt: "2027-02-18T13:00:00Z"}, now)).to.equal("pending");
	});

	it("Is due at the trigger time", () => {
		expect(alertState({triggerAt: "2026-12-18T12:00:00Z"}, now)).to.equal("due");
	});

	it("Is due without a stale time", () => {
		expect(alertState({triggerAt: "2026-01-01T09:00:00Z", staleAt: null}, now)).to.equal("due");
	});

	it("Is due until the stale time", () => {
		expect(alertState({triggerAt: "2026-12-18T11:45:00Z", staleAt: "2026-12-18T12:00:00Z"}, now)).to.equal("due");
	});

	it("Is expired after the stale time", () => {
		expect(alertState({triggerAt: "2026-12-16T09:45:00Z", staleAt: "2026-12-16T11:00:00Z"}, now)).to.equal("expired");
	});

	it("Reads the time zone of the server", () => {
		// 12:30 in Amsterdam is 11:30 UTC, so the event ended before now
		expect(alertState({triggerAt: "2026-12-18T11:15:00+01:00", staleAt: "2026-12-18T12:30:00+01:00"}, now)).to.equal("expired");
	});
});
