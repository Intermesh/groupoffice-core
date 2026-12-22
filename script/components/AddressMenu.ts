import {a, btn, Component, Config, createComponent, EntityID, hr, Menu, t} from "@intermesh/goui";
import {MailtoFields, parseMailto} from "../util/Mailto.js";

/**
 * An e-mail address with the name that goes with it
 */
export interface MenuAddress {
	email: string,
	name?: string | null
}

/**
 * A contact with the address
 */
export interface AddressContact {
	id: string,
	name: string,
	isOrganization: boolean
}

/**
 * What the {@link AddressMenu} uses of the rest of GroupOffice. The modules are loaded when they're used: they need the
 * JMAP client, which isn't there when this file loads, like in the tests. Tests replace the functions.
 */
export const addressMenuServices = {
	/** Whether the address book module is available to the user */
	hasAddressBook: async (): Promise<boolean> => {
		const {modules} = await import("../Modules.js");
		return modules.isAvailable("community", "addressbook");
	},
	/** The contacts with the address, at most 10 */
	findContacts: async (email: string): Promise<AddressContact[]> => {
		const {jmapds} = await import("../jmap/index.js");
		const contactDS = jmapds("Contact");
		const ids = (await contactDS.query({filter: {email}, limit: 10} as any)).ids;
		return ids.length ? (await contactDS.get(ids)).list as any : [];
	},
	/** Open a contact in a window, like a link */
	openContact: async (id: string) => {
		const {LinkDetailWindow} = await import("./links/LinkDetailWindow.js");
		const win = new LinkDetailWindow("Contact");
		win.show();
		await win.load(id);
	},
	/** Open the global search, like main.search() */
	search: async (text: string) => {
		const {MainSearchWindow} = await import("../main/MainSearchWindow.js");
		const win = new MainSearchWindow();
		win.show();
		win.search(text);
	},
	/** Write a message with the program that the user chose, see go.showComposer() */
	compose: (cfg: Record<string, unknown>) => go.showComposer(cfg),
	/** The functions of the address book module for the ExtJS code, see its Index.ts */
	addressBook: () => go.modules.community.addressbook as {
		createContact(name: string, email: string): void,
		selectContact(query: string): Promise<string | undefined>,
		addEmailToContact(id: string, email: string): Promise<void>
	}
};

/**
 * The menu of an e-mail address, like the one of the old e-mail module: write to it, search for it in GroupOffice,
 * and open, create or add to the contacts with the address when the address book module is available.
 *
 * Modules add their own items with {@link extraItems}, like the e-mail module's "Messages from this sender". Show it
 * with {@link showForAddress}, or use {@link addressLink} for an address that opens it when clicked.
 *
 * @example
 * ```
 * const menu = new AddressMenu();
 * el.addEventListener("click", ev => menu.showForAddress(ev, {email: "piet@example.com", name: "Piet"}));
 * ```
 */
export class AddressMenu extends Menu {

	/**
	 * More items for an address, after the standard ones
	 */
	public extraItems?: (address: MenuAddress) => Component[];

	/** The address the menu was last shown for, so contacts that load late don't end up in a menu of another one */
	private current?: MenuAddress;

	constructor() {
		super();
		this.isDropdown = true;
		// shown again for every address
		this.removeOnClose = false;
	}

	/**
	 * Show the menu for an address
	 *
	 * @param coords Where, like the click on the address
	 * @param address
	 * @param mailto The other fields of a mailto link, for writing the message
	 * @param composer More configuration of go.showComposer() for Compose, like the entity and entityId of the item
	 *   the message is linked to
	 */
	public showForAddress(coords: {x: number, y: number} | MouseEvent, address: MenuAddress, mailto?: Partial<MailtoFields>, composer?: Record<string, unknown>) {
		this.current = address;
		this.items.clear();
		this.items.add(
			btn({
				icon: "edit",
				text: t("Compose"),
				handler: () => compose(address, mailto, composer)
			}),
			btn({
				icon: "search",
				text: t("Search through {product_name}").replace("{product_name}", productName()),
				// the whole address, not its words
				handler: () => void addressMenuServices.search('"' + address.email + '"')
			}),
			...(this.extraItems?.(address) ?? [])
		);

		this.showAt(coords);
		void this.addAddressBookItems(address);
	}

	/**
	 * Create contact and Add to contact, and the contacts with the address to open, when the address book module is
	 * available
	 */
	private async addAddressBookItems(address: MenuAddress) {
		if (!await addressMenuServices.hasAddressBook().catch(() => false)) {
			return;
		}
		let contacts: AddressContact[] = [];
		try {
			contacts = await addressMenuServices.findContacts(address.email);
		} catch (e) {
			// without them the menu still works
			console.warn("The contacts of " + address.email + " could not be loaded", e);
		}
		// the menu was shown for another address in the meantime
		if (this.current !== address) {
			return;
		}
		this.items.add(hr());
		if (contacts.length) {
			this.items.add(...contacts.map(contact => btn({
				icon: contact.isOrganization ? "business" : "person",
				text: t("Open") + ": " + contact.name,
				handler: () => void addressMenuServices.openContact(contact.id)
			})), hr());
		}
		this.items.add(
			btn({
				icon: "person_add",
				text: t("Create contact"),
				handler: () => addressMenuServices.addressBook().createContact(address.name ?? "", address.email)
			}),
			btn({
				icon: "person_search",
				text: t("Add to contact"),
				handler: async () => {
					// the sender's name as search
					const id = await addressMenuServices.addressBook().selectContact(address.name ?? "");
					if (id) {
						await addressMenuServices.addressBook().addEmailToContact(id, address.email);
					}
				}
			})
		);
	}
}

/**
 * The name of the product, which may be another one than GroupOffice
 */
function productName(): string {
	return (typeof GO !== "undefined" && GO.settings?.config?.product_name) || "GroupOffice";
}

/**
 * Write to the address with the program that the user chose, see go.showComposer()
 */
function compose(address: MenuAddress, mailto?: Partial<MailtoFields>, composer?: Record<string, unknown>) {
	addressMenuServices.compose({...composer, ...mailto, to: mailto?.to || address.email, name: address.name ?? undefined});
}

let shared: AddressMenu | undefined;

/**
 * The menu that mailto links open
 */
export function sharedAddressMenu(): AddressMenu {
	return shared ??= new AddressMenu();
}

/**
 * What a mailto link tells the {@link AddressMenu}, in the dataSet of its component
 */
export interface AddressLinkData {
	/** The name of the address, for Compose and Create contact */
	name?: string,
	/** The item that the message is linked to, like the contact the address belongs to */
	entity?: string,
	entityId?: EntityID,
	/** The module's own items */
	extraItems?: AddressMenu["extraItems"]
}

/**
 * Open the {@link AddressMenu} for every mailto link on the page, so modules render plain mailto links
 *
 * The component of a link may have {@link AddressLinkData} in its dataSet:
 *
 * ```
 * a({href: "mailto:" + email, text: email, dataSet: {name: contact.name, entity: "Contact", entityId: contact.id}})
 * ```
 *
 * A link that isn't a component, like one of the ExtJS code, may have the attributes data-name, data-entity and
 * data-entity-id.
 *
 * A click that a handler took already (preventDefault()), or with a modifier key, is left alone. It listens in the
 * capture phase, before the old e-mail module's listener of mailto links, which then sees the click is handled. Links
 * in a frame, like a message, need a listener of their own, see showForAddress().
 *
 * @param doc The document of the page
 * @return A function that stops listening
 */
export function listenToMailtoLinks(doc: Document = document): () => void {
	const onClick = (e: MouseEvent) => {
		if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
			return;
		}
		const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
		const href = link?.getAttribute("href") ?? "";
		if (!link || !/^mailto:/i.test(href)) {
			return;
		}
		// the user selected the text of the link
		if ((doc.defaultView?.getSelection()?.toString() ?? "").length > 0) {
			return;
		}
		const fields = parseMailto(href);
		const email = fields?.to.split(",")[0].trim();
		if (!fields || !email) {
			return;
		}
		e.preventDefault();
		const data: AddressLinkData = Component.registry.get(link)?.dataSet ?? link.dataset;
		const composer = data.entity && data.entityId ? {entity: data.entity, entityId: data.entityId} : undefined;
		const menu = sharedAddressMenu();
		menu.extraItems = data.extraItems;
		menu.showForAddress(e, {email, name: data.name || null}, fields, composer);
	};
	doc.addEventListener("click", onClick, {capture: true});
	return () => doc.removeEventListener("click", onClick, {capture: true});
}

/**
 * An e-mail address as a mailto link, which opens the {@link AddressMenu} (see {@link listenToMailtoLinks}). It shows
 * the name, or the address when there's no name, with the address in the tooltip.
 *
 * @param address
 * @param config Like extraItems for the module's own items, which only this link gets
 */
export function addressLink(address: MenuAddress, config?: {extraItems?: AddressMenu["extraItems"]} & Config<Component>) {
	const {extraItems, ...rest} = config ?? {};
	return a({
		cls: "go-address-link",
		href: "mailto:" + encodeURIComponent(address.email).replace(/%40/g, "@"),
		text: address.name || address.email,
		title: address.email,
		dataSet: {name: address.name ?? undefined, extraItems} satisfies AddressLinkData,
		...rest
	});
}

/**
 * Create an {@link AddressMenu}
 */
export const addressmenu = (config?: Config<AddressMenu>) => createComponent(new AddressMenu(), config);
