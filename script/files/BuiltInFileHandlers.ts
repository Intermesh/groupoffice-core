import {t} from "@intermesh/goui";
import {client} from "../jmap/index.js";
import {userDS} from "../auth/index.js";
import {mediaKind, viewMedia} from "../components/MediaWindow.js";
import {viewImages} from "../components/ImageWindow.js";
import {FileHandler, FileHandlerItem, FileHandlers, FileHandlerTarget, isViewableImage, viewableImages} from "./FileHandlers.js";
import {files} from "./Files.js";

/**
 * The URL that sends the item inline: of its blob, or of the file of the old files module, which has no blob
 */
export function inlineUrl(item: FileHandlerItem, target?: FileHandlerTarget): string | undefined {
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
		// with the other images it's shown with, like those of a message. Only the item itself has the target.
		const {images, index} = viewableImages(item);
		const viewed = images.map(image => {
			const t = image === images[index] ? target : undefined;
			return {url: inlineUrl(image, t) ?? "", name: image.name, download: () => void download(image, t)};
		});
		if (viewed[index].url) {
			viewImages(viewed, index);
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
		// Always a tab of the browser, also for audio and video: the players are handlers of their own
		const url = inlineUrl(item, target);
		if (url) {
			window.open(url, "_blank");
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

/**
 * The content of an item as text, for handlers that read it in the browser, like those of vCard and iCalendar files
 *
 * @param item
 * @param target The file of the old files module, which has no blob
 * @throws When it can't be read
 */
export async function fileHandlerText(item: FileHandlerItem, target?: FileHandlerTarget): Promise<string> {
	const response = item.blobId
		? await fetch(await client.getBlobURL(item.blobId))
		: target ? await fetch(files.inlineUrl(target.fileId), {credentials: "include"}) : undefined;

	if (!response || !response.ok) {
		throw t("The file could not be read");
	}

	return response.text();
}

/**
 * The ID of a stored blob with the content of an item, for server methods that import a blob. An item that has none,
 * like a file of the old files module or a file that a module provides by another kind of ID, is uploaded.
 *
 * @param item
 * @param text The content, see {@link fileHandlerText}
 * @param type The content type for the upload, like "text/calendar"
 */
export async function fileHandlerStoredBlobId(item: FileHandlerItem, text: string, type: string): Promise<string> {
	if (item.blobId && /^[0-9a-f]{40}$/.test(item.blobId)) {
		return item.blobId;
	}

	return (await client.upload(new File([text], item.name, {type}))).id;
}
