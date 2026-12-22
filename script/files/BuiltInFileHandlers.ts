import {t} from "@intermesh/goui";
import {client} from "../jmap/index.js";
import {userDS} from "../auth/index.js";
import {viewFile} from "../components/MediaWindow.js";
import {FileHandlers} from "./FileHandlers.js";
import {files} from "./Files.js";

/**
 * The file handlers, with "Open in browser" and "Download" built in
 *
 * @see FileHandlers
 */
export const fileHandlers = new FileHandlers([{
	id: "browser",
	// a getter, because the translations load after this script
	get name() {
		return t("Open in browser");
	},
	icon: "open_in_browser",
	supports: () => true,
	open: (item, target) => {
		if (item.blobId) {
			viewFile(client.downloadUrl(item.blobId) + "&inline=1", item.name, item.mediaType);
		} else if (target) {
			// a file of the old files module has no blob
			files.view(target.fileId, item.name);
		}
	}
}, {
	id: "download",
	get name() {
		return t("Download");
	},
	icon: "download",
	supports: () => true,
	open: (item, target) => {
		if (item.blobId) {
			return client.downloadBlobId(item.blobId, item.name);
		} else if (target) {
			files.download(target.fileId);
		}
	}
}]);

/**
 * The defaults of the user are the "fileHandlers" property of the user: a handler per file extension. They're managed
 * in the "Open with" menu and in the settings of the user.
 */
fileHandlers.defaults = {
	get: extension => client.user.fileHandlers?.[extension]?.handlerId,

	set: async (extension, handlerId) => {
		const defaults: Record<string, { handlerId: string }> = {};
		for (const ext in client.user.fileHandlers ?? {}) {
			defaults[ext] = {handlerId: client.user.fileHandlers![ext].handlerId};
		}

		if (handlerId) {
			defaults[extension] = {handlerId};
		} else {
			delete defaults[extension];
		}

		await userDS.update(client.user.id, {fileHandlers: defaults});

		// at once: the client loads the changed user a moment later
		client.user.fileHandlers = defaults;
	}
};
