import {translate} from "@intermesh/goui";

/**
 * A module with a GOUI script, as the capabilities give it
 */
export interface ModuleEntry {
	/**
	 * The package, null for a legacy module
	 */
	package: string | null,
	name: string,
	/**
	 * The specifier of the script, resolved by the import map, like "@intermesh/community-notes"
	 */
	entry: string
}

/**
 * Imports the scripts of the modules, each with its own translations
 *
 * A script calls modules.register() when it's evaluated, and the t() calls in its config run then, before the user
 * has logged in. So the translations of a module are loaded, and made the default of t(), right before its script is
 * evaluated. The scripts are evaluated one by one for that, but they are downloaded at the same time. Afterwards the
 * default of t() is core again.
 *
 * Apart from the module registry, so it can be tested without a client.
 *
 * @param entries The modules with a GOUI script
 * @param lang The translations of all modules by package and name, like GO.lang
 * @param load Imports a script by its specifier
 * @param preload Starts downloading a script without evaluating it
 */
export async function importModules(
	entries: ModuleEntry[],
	lang: Record<string, Record<string, any> | undefined>,
	load: (entry: string) => Promise<unknown>,
	preload: (entry: string) => void = () => {}
): Promise<void> {
	entries.forEach(m => preload(m.entry));

	try {
		for (const m of entries) {
			const pkg = m.package ?? "legacy";
			translate.load(lang[pkg]?.[m.name] ?? {}, pkg, m.name);
			try {
				await load(m.entry);
			} catch (e) {
				console.error("Module loading error: ", e);
			}
		}
	} finally {
		translate.setDefaultModule("core", "core");
	}
}

/**
 * Starts downloading a module script, see {@link importModules()}
 *
 * The browser doesn't resolve a bare specifier in a link, so it's resolved with the import map first.
 */
export function preloadModule(entry: string): void {
	const link = document.createElement("link");
	link.rel = "modulepreload";
	link.href = import.meta.resolve(entry);
	document.head.appendChild(link);
}
