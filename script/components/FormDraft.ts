import {EntityID, State} from "@intermesh/goui";

/**
 * A draft stored by {@link FormDraft}
 */
export interface FormDraftData {
	/**
	 * Time of saving in milliseconds since the epoch
	 */
	savedAt: number,

	/**
	 * modifiedAt of the entity when it was loaded in the form. Used to warn that the item has changed since then.
	 */
	modifiedAt?: string,

	/**
	 * The modified form values
	 */
	values: Record<string, any>
}

/**
 * Unsaved form values of one dialog, kept in the browser's local storage
 *
 * They survive a browser crash or a tab that was closed by accident, so the dialog can offer to restore them.
 * {@link FormWindow} uses this when `draftRecovery` is enabled.
 *
 * Drafts are stored per user through {@link State}, removed on logout (not on the logout after inactivity) and expire
 * after {@link maxAge}.
 */
export class FormDraft {

	/**
	 * Drafts older than this number of milliseconds are removed
	 */
	public static maxAge = 7 * 24 * 60 * 60 * 1000;

	/**
	 * Set to false to stop storing drafts. A logout does that, because open dialogs save their draft again when the
	 * page reloads.
	 */
	public static saving = true;

	private static readonly idPrefix = "draft-";

	private static expiredRemoved = false;

	private readonly id: string;

	/**
	 * Constructor
	 *
	 * @param entityName Name of the entity the form edits
	 * @param entityId ID of the entity, or undefined for a new one
	 */
	constructor(entityName: string, entityId?: EntityID) {
		this.id = FormDraft.idPrefix + entityName + "-" + (entityId ?? "new");

		if(!FormDraft.expiredRemoved) {
			FormDraft.expiredRemoved = true;
			FormDraft.removeExpired();
		}
	}

	/**
	 * Get the stored draft, if there is one that hasn't expired
	 */
	public get(): FormDraftData | undefined {
		const state = State.get();
		if(!state.hasItem(this.id)) {
			return undefined;
		}

		let draft;
		try {
			draft = state.getItem(this.id) as FormDraftData;
		} catch (e) {
			// invalid JSON
			draft = undefined;
		}

		if(!draft || !draft.values || FormDraft.isExpired(draft)) {
			this.remove();
			return undefined;
		}

		return draft;
	}

	/**
	 * Store the draft
	 *
	 * @param values The modified form values
	 * @param modifiedAt modifiedAt of the entity when it was loaded
	 * @return false if it wasn't stored: the browser refused it, for example because the storage is full, or
	 *   {@link saving} is off
	 */
	public save(values: Record<string, any>, modifiedAt?: string): boolean {
		if(!FormDraft.saving) {
			return false;
		}
		const draft: FormDraftData = {savedAt: Date.now(), modifiedAt, values};
		try {
			State.get().setItem(this.id, draft);
			return true;
		} catch (e) {
			console.warn("Could not store form draft", e);
			return false;
		}
	}

	/**
	 * Remove the stored draft
	 */
	public remove() {
		State.get().removeItem(this.id);
	}

	/**
	 * Remove all drafts of the current user. Called on logout.
	 */
	public static removeAll() {
		const state = State.get();
		state.ids(FormDraft.idPrefix).forEach(id => state.removeItem(id));
	}

	/**
	 * Remove the expired drafts of all users of this browser
	 *
	 * Drafts of another user who shared the browser expire too, also when that user doesn't come back.
	 */
	public static removeExpired() {
		const keys: string[] = [];
		for (let i = 0; i < localStorage.length; i++) {
			const key = localStorage.key(i);
			// State keys are "state-<prefix>-<id>" or "state-<id>"
			if(key !== null && key.startsWith("state-") && key.includes("-" + FormDraft.idPrefix)) {
				keys.push(key);
			}
		}

		keys.forEach(key => {
			let draft;
			try {
				draft = JSON.parse(localStorage.getItem(key)!);
			} catch (e) {
				draft = undefined;
			}
			if(!draft || typeof draft.savedAt !== "number" || FormDraft.isExpired(draft)) {
				localStorage.removeItem(key);
			}
		});
	}

	private static isExpired(draft: FormDraftData) {
		return Date.now() - draft.savedAt > FormDraft.maxAge;
	}
}
