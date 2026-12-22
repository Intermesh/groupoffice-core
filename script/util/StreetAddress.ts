/**
 * The parts of a street address that a map needs
 */
export interface StreetAddressParts {
	address?: string | null,
	zipCode?: string | null,
	city?: string | null,
	country?: string | null
}

/**
 * A link that shows a street address on a map, like go.util.streetAddress() of the ExtJS code: the maps app of the
 * device (geo: on Android and Linux, maps: on Apple devices), and OpenStreetMap on Windows, which has no app for it.
 *
 * @link https://en.wikipedia.org/wiki/Geo_URI_scheme
 * @param parts
 * @param platform The platform, like navigator.userAgent
 * @return The link, and whether it opens in a new window
 */
export function streetAddressLink(parts: StreetAddressParts, platform = navigator.userAgent): {href: string, newWindow: boolean} {
	const windows = /windows/i.test(platform), apple = /mac|iphone|ipad/i.test(platform);
	let address = parts.address ?? "";
	if (parts.zipCode) {
		address += ", " + parts.zipCode.replace(/ /g, "");
	}
	if (windows && parts.city) {
		address += ", " + parts.city;
	}
	if (parts.country) {
		address += ", " + parts.country;
	}
	const proto = windows ? "https://www.openstreetmap.org/search?query=" : apple ? "maps:q=" : "geo:0,0?q=";
	return {href: proto + encodeURIComponent(address).replace(/%20/g, "+"), newWindow: windows};
}
