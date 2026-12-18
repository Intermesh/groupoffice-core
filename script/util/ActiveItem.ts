import {EntityID, FunctionUtil} from "@intermesh/goui";
import {client} from "../jmap/index.js";

/**
 * Id of an item that has no single id, like an e-mail message: {accountId, mailbox, uid}
 */
export type ActiveItemId = EntityID | Record<string, string | number>;

/**
 * Tells the server which item the user has open, with User/setActiveItem
 *
 * AI assistants connected through the MCP server use it to find out what "this e-mail" or "this contact" is. Call
 * {@link ActiveItem.set} only when the user opens an item, not for reloads, previews or prefetching. Detail panels
 * call it in their load() method.
 *
 * Calls are buffered, so clicking through a list sends only the item the user stops at.
 */
class ActiveItem {
	/**
	 * Milliseconds to wait for the user to stop clicking through items
	 */
	public delay = 1000;

	/**
	 * Send the same item again after this many milliseconds. The server forgets it after 30 minutes.
	 */
	private resendAfter = 10 * 60 * 1000;

	private lastKey?: string;
	private lastTime = 0;

	private readonly send = FunctionUtil.buffer(this.delay, (entity: string, id: ActiveItemId, title: string) => {
		client.jmap("User/setActiveItem", {entity, id, title}).catch((e: any) => {
			console.warn("Could not set the active item", e);
		});
	});

	/**
	 * Whether the server should be told about opened items
	 *
	 * Only users who may use an AI assistant through the MCP server need it.
	 */
	public isEnabled(): boolean {
		// Not modules.isAvailable(): importing Modules.ts here would run it before the client exists, because
		// DetailPanel imports this file while the client is still loading.
		return go.Modules.isAvailable("community", "mcp");
	}

	/**
	 * Set the item the user opened
	 *
	 * @param entity Entity name, like "Contact", or "Email" for an e-mail message
	 * @param id The id of the entity, or an object for an item without a single id
	 * @param title A title, like the subject. Never the content of the item.
	 */
	public set(entity: string, id: ActiveItemId, title: string) {
		// A side feature must never break opening the item
		try {
			if (!this.isEnabled()) {
				return;
			}

			// Reloads of the open item, like after a change by the AI assistant, don't need a request
			const key = entity + ":" + JSON.stringify(id);
			const now = Date.now();
			if (key === this.lastKey && now - this.lastTime < this.resendAfter) {
				return;
			}
			this.lastKey = key;
			this.lastTime = now;

			void this.send(entity, id, title ?? "");
		} catch (e) {
			console.warn("Could not set the active item", e);
		}
	}
}

/**
 * Tells the server which item the user has open. Also available to ExtJS as window.groupofficeCore.activeItem.
 */
export const activeItem = new ActiveItem();
