import {t} from "@intermesh/goui";
import {client} from "../jmap/index.js";
import {userDS} from "../auth/index.js";
import {mediaKind, viewFile, viewMedia} from "../components/MediaWindow.js";
import {viewImages} from "../components/ImageWindow.js";
import {FileHandler, FileHandlerItem, FileHandlers, FileHandlerTarget, isViewableImage} from "./FileHandlers.js";
import {files} from "./Files.js";

/**
 * The URL that sends the item inline: of its blob, or of the file of the old files module, which has no blob
 */
function inlineUrl(item: FileHandlerItem, target?: FileHandlerTarget): string | undefined {
	if (item.blobId) {
		return client.downloadUrl(item.blobId) + "&inline=1";
	}
	return target ? files.inlineUrl(target.fileId) : undefined;
}

function download(item: FileHandlerItem, target?: FileHandlerTarget) {
	if (item.blobId) {
		return client.downloadBlobId(item.blobId, item.name);
	} else if (target) {
		files.download(target.fileId);
	}
}

/**
 * A handler that plays audio or video in a MediaWindow
 */
function player(kind: "audio" | "video", id: string, name: () => string, icon: FileHandler["icon"]): FileHandler {
	return {
		id,
		get name() {
			return name();
		},
		icon,
		supports: item => (mediaKind(item.mediaType) ?? mediaKind(item.name)) === kind,
		isDefault: () => true,
		open: (item, target) => {
			const url = inlineUrl(item, target);
			if (url) {
				// the kind is certain here, also when the type of the blob says otherwise
				viewMedia(url, item.name, kind + "/*");
			}
		}
	};
}

/**
 * The file handlers. Built in are the image viewer, the video and audio player, "Open in browser" and "Download". The
 * last two support every file.
 *
 * @see FileHandlers
 */
export const fileHandlers = new FileHandlers([{
	id: "imageviewer",
	// a getter, because the translations load after this script
	get name() {
		return t("Image viewer");
	},
	icon: "image",
	supports: isViewableImage,
	isDefault: () => true,
	open: (item, target) => {
		const url = inlineUrl(item, target);
		if (url) {
			viewImages([{url, name: item.name, download: () => void download(item, target)}]);
		}
	}
},
	player("video", "videoplayer", () => t("Video player"), "movie"),
	player("audio", "audioplayer", () => t("Audio player"), "music_note"),
{
	id: "browser",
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
	open: download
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
