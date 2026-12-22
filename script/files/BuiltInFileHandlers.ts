import {t} from "@intermesh/goui";
import {client} from "../jmap/index.js";
import {viewFile} from "../components/MediaWindow.js";
import {FileHandlers} from "./FileHandlers.js";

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
	open: item => {
		viewFile(client.downloadUrl(item.blobId) + "&inline=1", item.name, item.mediaType);
	}
}, {
	id: "download",
	get name() {
		return t("Download");
	},
	icon: "download",
	supports: () => true,
	open: item => client.downloadBlobId(item.blobId, item.name)
}]);
