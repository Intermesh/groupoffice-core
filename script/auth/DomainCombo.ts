import {Config, createComponent, SelectField, t} from "@intermesh/goui";
import {client, jmapds} from "../jmap/index.js";
import {modules} from "../Modules.js";

/**
 * Entities of modules that add authentication domains, with their module
 */
const domainEntities = [
	{entity: "ImapAuthServer", package: "community", module: "imapauthenticator"},
	{entity: "LdapAuthServer", package: "community", module: "ldapauthenticator"}
];

/**
 * Combo box with authentication domains available
 * Authentication domains can be filled by modules like imapauthenticator or ldapauthenticator.
 */
export class DomainCombo extends SelectField {

	constructor() {
		super();

		this.label = t("Domain");
		this.name = "domain";
		this.placeholder = t("None");

		this.loadDomains();

		// Show the domain of a server that was just added, also when this combo is already open
		const onChange = () => void this.reloadDomains();
		const dataSources = domainEntities
			.filter(e => modules.isAvailable(e.package, e.module))
			.map(e => jmapds(e.entity));

		dataSources.forEach(ds => ds.on("change", onChange));
		this.on("remove", () => {
			dataSources.forEach(ds => ds.un("change", onChange));
		});
	}

	private loadDomains() {

		const domains =  client.session!.auth.domains || [];

		this.options = [{value:null, text: t("None")}, ...domains.map((domain: string) => ({
			value: domain,
			text: domain
		}))];

		this.hidden = this.options.length === 1;

	}

	/**
	 * Fetch the domains from the server again
	 */
	async reloadDomains() {
		await client.reloadAuthDomains();
		const value = this.value;
		this.loadDomains();
		this.value = value;
	}
}

/**
 * Shorthand function to create {@link DomainCombo}
 *
 * @param config
 */
export const domaincombo = (config?: Config<DomainCombo>) => createComponent(new DomainCombo(), config);
