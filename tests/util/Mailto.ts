import {expect} from "chai";
import {describe} from "mocha";
import {parseMailto} from "../../script/util/Mailto.js";

describe("parseMailto", () => {
	it("Reads the addresses and the header fields", () => {
		expect(parseMailto("mailto:a@example.com,b@example.com?CC=c@example.com&bcc=d@example.com&subject=Hello%20there&body=Line%201%0D%0ALine%202"))
			.to.deep.equal({to: "a@example.com,b@example.com", cc: "c@example.com", bcc: "d@example.com", subject: "Hello there", body: "Line 1\nLine 2"});
	});

	it("Decodes after splitting, so an encoded & or = stays in the value", () => {
		expect(parseMailto("mailto:a@example.com?subject=Q%26A&body=a%3Db%26c%3Dd")).to.include({subject: "Q&A", body: "a=b&c=d"});
	});

	it("Keeps a + as it is", () => {
		expect(parseMailto("mailto:a+tag@example.com?body=1+1%2B1")).to.include({to: "a+tag@example.com", body: "1+1+1"});
	});

	it("Adds the to field to the addresses, without empty ones", () => {
		expect(parseMailto("mailto:?to=a@example.com&to=b@example.com&subject=x")!.to).to.equal("a@example.com, b@example.com");
	});

	it("Ignores other fields and fields without a name", () => {
		expect(parseMailto("mailto:a@example.com?in-reply-to=%3Cid%40example.com%3E&=x&from=evil@example.com&subject"))
			.to.deep.equal({to: "a@example.com", cc: "", bcc: "", subject: "", body: ""});
	});

	it("Keeps a malformed escape instead of failing", () => {
		expect(parseMailto("mailto:a@example.com?subject=100%")!.subject).to.equal("100%");
	});

	it("Returns undefined for other links", () => {
		expect(parseMailto("https://example.com/?mailto:a@example.com")).to.equal(undefined);
		expect(parseMailto("javascript:alert(1)")).to.equal(undefined);
	});

	it("Keeps HTML as text", () => {
		expect(parseMailto("mailto:a@example.com?body=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E")!.body).to.equal("<img src=x onerror=alert(1)>");
	});
});
