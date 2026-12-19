/**
 * The fields of a mailto link that GroupOffice uses, as text
 */
export interface MailtoFields {
	/** Addresses, separated by commas */
	to: string,
	cc: string,
	bcc: string,
	subject: string,
	/** Plain text */
	body: string
}

/**
 * Decode a percent-encoded part of a mailto link. A "+" stays a "+": a mailto link isn't form encoded.
 */
function decode(part: string): string {
	try {
		return decodeURIComponent(part);
	} catch (e) {
		// a malformed escape is kept as it is
		return part;
	}
}

/**
 * Parse a mailto link (RFC 6068), like "mailto:a@example.com,b@example.com?cc=c@example.com&subject=Hi&body=Line%0D%0A"
 *
 * The link is split before it's decoded, so an encoded "&" or "=" in the body stays part of it. Field names are case
 * insensitive, a "to" field adds to the addresses, and other fields, like "In-Reply-To", are ignored. The values are
 * text: the composer escapes them.
 *
 * @return undefined when it isn't a mailto link
 */
export function parseMailto(link: string): MailtoFields | undefined {
	link = link.trim();
	if (!/^mailto:/i.test(link)) {
		return undefined;
	}
	const fields: MailtoFields = {to: "", cc: "", bcc: "", subject: "", body: ""};
	const rest = link.substring(7);
	const q = rest.indexOf("?");
	const to = [decode(q === -1 ? rest : rest.substring(0, q))];
	const cc: string[] = [], bcc: string[] = [];
	if (q !== -1) {
		for (const pair of rest.substring(q + 1).split("&")) {
			const eq = pair.indexOf("=");
			if (eq < 1) {
				continue;
			}
			const name = decode(pair.substring(0, eq)).toLowerCase(), value = decode(pair.substring(eq + 1));
			switch (name) {
				case "to": to.push(value); break;
				case "cc": cc.push(value); break;
				case "bcc": bcc.push(value); break;
				case "subject": fields.subject = value; break;
				// line breaks are CRLF in a mailto link
				case "body": fields.body = value.replace(/\r\n?/g, "\n"); break;
			}
		}
	}
	const join = (list: string[]) => list.map(s => s.trim()).filter(s => s !== "").join(", ");
	fields.to = join(to);
	fields.cc = join(cc);
	fields.bcc = join(bcc);
	return fields;
}
