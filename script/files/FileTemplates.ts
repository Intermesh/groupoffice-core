import {Component, EntityID} from "@intermesh/goui";

/**
 * A template for new documents of the files module, see FileTemplate on the server
 */
export interface DocumentTemplate {
	id: EntityID,
	name: string,
	/**
	 * Lower case, without the dot
	 */
	extension: string,
	/**
	 * Whether it has tags to fill in, like {{contact.name}}
	 */
	hasTags: boolean
}

/**
 * An item that fills in a template, like a contact
 */
export interface DocumentSource {
	entity: string,
	entityId: EntityID
}

/**
 * The document that the user is making
 */
export interface NewDocumentContext {
	template: DocumentTemplate,
	/**
	 * The folder where it's saved
	 */
	folderId: EntityID,
	/**
	 * The item that the user started from. Not given in the files module, where the folder can belong to an item.
	 */
	source?: DocumentSource
}

/**
 * Lets the user choose how a template is filled in, in the dialog for a new document
 */
export interface TemplateFillerPanel extends Component {
	/**
	 * Called when the dialog opens and when the user picks another template or folder
	 *
	 * @return The proposed name of the document, without extension
	 */
	setContext(context: NewDocumentContext): Promise<string | undefined>,

	/**
	 * The items that the user chose, which are sent to the server
	 */
	getSources(): DocumentSource[]
}

/**
 * Fills in templates. Without it, a new document is a copy of its template.
 *
 * A module registers itself when the user is authenticated, and fills in the document on the server when it's made:
 *
 * ```
 * fileTemplates.filler = {
 * 	createPanel: () => new SourcesPanel()
 * };
 * ```
 */
export interface TemplateFiller {
	/**
	 * @param onName Called when another choice of the user gives another name
	 */
	createPanel: (onName: (name: string) => void) => TemplateFillerPanel
}

/**
 * The templates for new documents of the files module, and the module that fills them in
 */
export const fileTemplates: { filler?: TemplateFiller } = {};
