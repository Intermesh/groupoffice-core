// Only the type, so this file can be tested without the components
import type {FieldSet} from "./CustomFields.js";

/**
 * Check if a custom field set is meant for an entity
 *
 * A field set can be limited with its filter. For example, one of contacts to organizations and to address books, and
 * one of files to folders. The dialog of the field set sets it, see {@link CustomFields.registerFieldSetDialog}.
 *
 * @param fieldSet
 * @param entity The values that the filter is checked against, like isOrganization and addressBookId
 * @param only Check these filter properties only
 */
export function matchesFieldSetFilter(fieldSet: Pick<FieldSet, "filter">, entity: Record<string, any>, only?: string[]): boolean {
	const filter = fieldSet.filter;
	if (!filter || Array.isArray(filter)) {
		// PHP sends an empty filter as an array
		return true;
	}

	for (const name in filter) {
		if (only && !only.includes(name)) {
			continue;
		}

		const v = filter[name];
		// IDs can be strings or numbers
		if (Array.isArray(v) ? !v.some(i => i == entity[name]) : v != entity[name]) {
			return false;
		}
	}

	return true;
}
