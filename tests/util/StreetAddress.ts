import {expect} from "chai";
import {describe} from "mocha";
import {streetAddressLink} from "../../script/util/StreetAddress.js";

describe("streetAddressLink()", () => {
	const address = {address: "Kerkstraat 1", zipCode: "1234 AB", city: "Den Bosch", country: "Netherlands"};

	it("Opens the maps app of Apple devices", () => {
		expect(streetAddressLink(address, "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"))
			.to.deep.equal({href: "maps:q=Kerkstraat+1%2C+1234AB%2C+Netherlands", newWindow: false});
	});

	it("Opens a geo link on other devices", () => {
		expect(streetAddressLink(address, "Mozilla/5.0 (Linux; Android 15)").href).to.equal("geo:0,0?q=Kerkstraat+1%2C+1234AB%2C+Netherlands");
	});

	it("Opens OpenStreetMap with the city on Windows, which has no maps app for links", () => {
		expect(streetAddressLink(address, "Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).to.deep.equal({
			href: "https://www.openstreetmap.org/search?query=Kerkstraat+1%2C+1234AB%2C+Den+Bosch%2C+Netherlands",
			newWindow: true
		});
	});
});
