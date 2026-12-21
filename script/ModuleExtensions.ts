/**
 * Add a second registration of a module to the first, like a legacy module that registers its entities in its ExtJS
 * script and its extensions in its GOUI script
 *
 * The first registration keeps what it set; the second adds what the first doesn't have. The extensions of both are
 * kept, the first ones first. Returns the properties that both set and that the second can't change, to warn about.
 *
 * @param config The first registration, which is changed
 * @param added The second registration
 */
export function mergeModuleConfig(config: Record<string, any>, added: Record<string, any>): string[] {
	const conflicts: string[] = [];
	for (const key of Object.keys(added)) {
		if (key === "package" || key === "name") {
			continue;
		}
		if (key === "extensions") {
			const extensions: Record<string, unknown[]> = {...(config.extensions ?? {})};
			for (const point of Object.keys(added.extensions ?? {})) {
				extensions[point] = [...(extensions[point] ?? []), ...added.extensions[point]];
			}
			config.extensions = extensions;
		} else if (key === "entities") {
			config.entities = [...(config.entities ?? []), ...(added.entities ?? [])];
		} else if (config[key] === undefined) {
			config[key] = added[key];
		} else if (config[key] !== added[key]) {
			conflicts.push(key);
		}
	}
	return conflicts;
}
