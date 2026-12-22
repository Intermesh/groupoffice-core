import {btn, Button, MaterialIcon, Window} from "@intermesh/goui";

/**
 * An option that a module adds to a menu of the files module
 */
export interface FileOption<Item> {
	/**
	 * Unique ID, like "legacy/email"
	 */
	id: string,
	/**
	 * Translated name for the menu
	 */
	name: string,
	icon: MaterialIcon,
	/**
	 * Whether the option is in the menu for these items. There's always at least one.
	 */
	supports: (items: Item[]) => boolean
}

/**
 * The options that modules add to a menu of the files module, see {@link FileShare} and {@link FileActions}
 */
export abstract class FileOptions<Item, Option extends FileOption<Item>> {

	private readonly options: Option[] = [];

	/**
	 * Register an option. An option with the same ID is replaced.
	 */
	public register(option: Option) {
		const index = this.options.findIndex(o => o.id === option.id);
		if (index === -1) {
			this.options.push(option);
		} else {
			this.options[index] = option;
		}
	}

	/**
	 * The options for the items, in the order they registered
	 */
	public supporting(items: Item[]): Option[] {
		return items.length ? this.options.filter(o => o.supports(items)) : [];
	}

	/**
	 * A menu button for every option that supports the items. An error of the option is shown to the user.
	 */
	public buttons(items: Item[]): Button[] {
		return this.supporting(items).map(option => btn({
			itemId: option.id,
			text: option.name,
			icon: option.icon,
			handler: async () => {
				try {
					await this.run(option, items);
				} catch (e) {
					void Window.error(e);
				}
			}
		}));
	}

	protected abstract run(option: Option, items: Item[]): void | Promise<void>;
}
