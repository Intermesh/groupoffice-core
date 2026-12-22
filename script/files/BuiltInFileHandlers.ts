import {t} from "@intermesh/goui";
import {client} from "../jmap/index.js";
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
