/**
 * The additions of modules to an extension point, see ModuleConfig.extensions
 *
 * Apart from the module registry, so it can be tested without a client.
 *
 * @param configs The client modules, in the order they registered
 * @param point The name of the extension point, like "community/email/emailActions"
 * @param isAvailable Whether the current user may use a module
 */
export function collectExtensions<T>(
	configs: {package: string, name: string, extensions?: Record<string, unknown[]>}[],
	point: string,
	isAvailable: (pkg: string, name: string) => boolean
): T[] {
	const items: T[] = [];
	for (const config of configs) {
		const added = config.extensions?.[point];
		if (added && isAvailable(config.package, config.name)) {
			items.push(...(added as T[]));
		}
	}
	return items;
}
