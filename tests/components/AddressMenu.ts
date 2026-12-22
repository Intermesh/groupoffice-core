import {expect} from "chai";
import {describe} from "mocha";
import {a, btn, Button} from "@intermesh/goui";
import {addressLink, AddressMenu, addressMenuServices, listenToMailtoLinks, sharedAddressMenu} from "../../script/components/AddressMenu.js";

describe("AddressMenu", () => {
	const saved = {...addressMenuServices};
	let calls: any[];
	let available: boolean;
	let contacts: {id: string, name: string, isOrganization: boolean}[];

	beforeEach(() => {
		calls = [];
		available = true;
		contacts = [{id: "5", name: "Piet Jansen", isOrganization: false}];
		Object.assign(addressMenuServices, {
			hasAddressBook: async () => available,
			findContacts: async (email: string) => {
				calls.push(["find", email]);
				return contacts;
			},
			openContact: async (id: string) => calls.push(["open", id]),
			search: async (text: string) => calls.push(["search", text]),
			compose: (cfg: any) => calls.push(["compose", cfg]),
			addressBook: () => ({
				createContact: (name: string, email: string) => calls.push(["create", name, email]),
				selectContact: async (query: string) => {
					calls.push(["select", query]);
					return "7";
				},
				addEmailToContact: async (id: string, email: string) => calls.push(["add", id, email])
			})
		});
	});

	afterEach(() => {
		Object.assign(addressMenuServices, saved);
	});

	const texts = (menu: AddressMenu) => menu.items.getArray().map(i => i instanceof Button ? i.text : i.el.tagName.toLowerCase());
	const item = (menu: AddressMenu, text: string) => menu.items.getArray().find(i => i instanceof Button && i.text.startsWith(text)) as Button;
	const click = (b: Button) => b.handler!.call(b, b, new MouseEvent("click"));
	const flush = () => new Promise(resolve => setTimeout(resolve));

	it("Offers to write, search and the address book, with the contacts that have the address", async () => {
		const menu = new AddressMenu();
		menu.extraItems = () => [btn({text: "Messages from this sender"})];
		menu.showForAddress({x: 10, y: 10}, {email: "piet@example.com", name: "Piet Jansen"});
		await flush();

		expect(texts(menu)).to.deep.equal(["Compose", "Search through GroupOffice", "Messages from this sender", "hr",
			"Open: Piet Jansen", "hr", "Create contact", "Add to contact"]);

		click(item(menu, "Compose"));
		click(item(menu, "Search"));
		click(item(menu, "Open:"));
		click(item(menu, "Create contact"));
		click(item(menu, "Add to contact"));
		await flush();
		expect(calls).to.deep.equal([
			["find", "piet@example.com"],
			["compose", {to: "piet@example.com", name: "Piet Jansen"}],
			["search", '"piet@example.com"'],
			["open", "5"],
			["create", "Piet Jansen", "piet@example.com"],
			["select", "Piet Jansen"],
			["add", "7", "piet@example.com"]
		]);
		menu.remove();
	});

	it("Writes with the fields of a mailto link", () => {
		const menu = new AddressMenu();
		menu.showForAddress({x: 0, y: 0}, {email: "a@example.com"}, {to: "a@example.com,b@example.com", subject: "Hi"});
		click(item(menu, "Compose"));
		expect(calls).to.deep.equal([["compose", {to: "a@example.com,b@example.com", subject: "Hi", name: undefined}]]);
		menu.remove();
	});

	it("Links the message to an item with the configuration of the composer", () => {
		const menu = new AddressMenu();
		menu.showForAddress({x: 0, y: 0}, {email: "a@example.com", name: "Anna"}, undefined, {entity: "Contact", entityId: "5"});
		click(item(menu, "Compose"));
		expect(calls).to.deep.equal([["compose", {entity: "Contact", entityId: "5", to: "a@example.com", name: "Anna"}]]);
		menu.remove();
	});

	it("Has no address book items without the address book module, and no contacts without matches", async () => {
		available = false;
		const menu = new AddressMenu();
		menu.showForAddress({x: 0, y: 0}, {email: "a@example.com"});
		await flush();
		expect(texts(menu)).to.deep.equal(["Compose", "Search through GroupOffice"]);
		expect(calls).to.deep.equal([], "no contacts are looked up");

		available = true;
		contacts = [];
		menu.showForAddress({x: 0, y: 0}, {email: "a@example.com"});
		await flush();
		expect(texts(menu)).to.deep.equal(["Compose", "Search through GroupOffice", "hr", "Create contact", "Add to contact"]);
		menu.remove();
	});

	it("Doesn't add the contacts of an address to the menu of another one", async () => {
		const menu = new AddressMenu();
		menu.showForAddress({x: 0, y: 0}, {email: "first@example.com"});
		menu.showForAddress({x: 0, y: 0}, {email: "second@example.com"});
		await flush();
		expect(texts(menu).filter(t => t.startsWith("Open"))).to.deep.equal(["Open: Piet Jansen"], "once, for the second address");
		menu.remove();
	});

	describe("mailto links", () => {
		let stop: () => void;
		beforeEach(() => {
			available = false;
			stop = listenToMailtoLinks();
		});
		afterEach(() => {
			stop();
			sharedAddressMenu().close();
			document.body.innerHTML = "";
		});

		const link = (html: string) => {
			document.body.innerHTML = html;
			return document.body.querySelector("a")!;
		};
		const clickLink = (el: Element, init: MouseEventInit = {}) => {
			const ev = new MouseEvent("click", {bubbles: true, cancelable: true, ...init});
			el.dispatchEvent(ev);
			return ev;
		};

		it("Opens the menu for a mailto link of a component, with the name and item of its dataSet", () => {
			const l = a({href: "mailto:piet@example.com", text: "Piet", dataSet: {name: "Piet", entity: "Contact", entityId: "5"}});
			l.render(document.body);
			clickLink(l.el);
			click(item(sharedAddressMenu(), "Compose"));
			expect(calls).to.deep.equal([["compose", {entity: "Contact", entityId: "5", to: "piet@example.com", cc: "", bcc: "", subject: "", body: "", name: "Piet"}]]);
			l.remove();
		});

		it("Opens the menu for a mailto link that isn't a component, with its data attributes", () => {
			const el = link('<a href="mailto:piet@example.com?subject=Hi" data-name="Piet" data-entity="Contact" data-entity-id="5">Piet</a>');
			expect(clickLink(el).defaultPrevented).to.equal(true);
			const menu = sharedAddressMenu();
			expect(texts(menu)).to.deep.equal(["Compose", "Search through GroupOffice"]);
			click(item(menu, "Compose"));
			expect(calls).to.deep.equal([["compose", {entity: "Contact", entityId: "5", to: "piet@example.com", cc: "", bcc: "", subject: "Hi", body: "", name: "Piet"}]]);
		});

		it("Leaves other links, handled clicks and clicks with a modifier key alone", () => {
			expect(clickLink(link('<a href="tel:+31123">Call</a>')).defaultPrevented).to.equal(false);
			const mail = link('<a href="mailto:piet@example.com">Piet</a>');
			expect(clickLink(mail, {ctrlKey: true}).defaultPrevented).to.equal(false);
			expect(sharedAddressMenu().hidden, "not with a modifier key").to.equal(true);
			// a handler before the listener: on the window, in the capture phase
			window.addEventListener("click", e => e.preventDefault(), {capture: true, once: true});
			clickLink(mail);
			expect(sharedAddressMenu().hidden, "not for a handled click").to.equal(true);
			clickLink(mail);
			expect(sharedAddressMenu().hidden, "but for the next one").to.equal(false);
		});

		it("Gives a link of addressLink() its name, the address in the tooltip and its own items", () => {
			const l = addressLink({email: "piet@example.com", name: "Piet"}, {extraItems: () => [btn({text: "Extra"})]});
			l.render(document.body);
			expect(l.el.innerText).to.equal("Piet");
			expect(l.el.title).to.equal("piet@example.com");
			expect(l.el.getAttribute("href")).to.equal("mailto:piet@example.com");
			clickLink(l.el);
			expect(texts(sharedAddressMenu())).to.deep.equal(["Compose", "Search through GroupOffice", "Extra"]);
			l.remove();
		});
	});
});
