import {viewImages} from "../components/ImageWindow.js";
import {mediaKind, viewMedia} from "../components/MediaWindow.js";

/**
 * A file in a blob, like an attachment of an e-mail
 */
export interface OpenableBlob {
	blobId: string,
	name?: string | null,
	/** The content type, like "image/png" */
	type?: string | null
}

/** What {@link openBlob} did */
export type OpenBlobAction = "image" | "media" | "browser" | "download";

const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp"];

/**
 * Whether a file is an image that the browser shows. SVG isn't: the server only sends it as a download.
 */
export function isImage(blob: OpenableBlob): boolean {
	const type = (blob.type ?? "").toLowerCase();
	if (type.startsWith("image/")) {
		return type !== "image/svg+xml";
	}
	const name = (blob.name ?? "").toLowerCase();
	return IMAGE_EXTENSIONS.includes(name.substring(name.lastIndexOf(".") + 1));
}

/**
 * Whether the browser shows a file in a tab of its own: PDF and plain text. The server sends other types, like HTML,
 * as a download anyway, see Response::isSafeInlineContentType().
 */
function showsInBrowser(blob: OpenableBlob): boolean {
	const type = (blob.type ?? "").toLowerCase();
	const name = (blob.name ?? "").toLowerCase();
	return type === "application/pdf" || type === "text/plain" || name.endsWith(".pdf");
}

/**
 * The URLs and downloads of blobs. The client is loaded when it's used: it isn't there when this file loads, like in
 * the tests. Tests replace the functions.
 */
export const openBlobServices = {
	/** The download URL, sent inline */
	inlineUrl: async (blobId: string): Promise<string> => {
		const {client} = await import("../jmap/index.js");
		return client.downloadUrl(blobId) + "&inline=1";
	},
	download: async (blob: OpenableBlob): Promise<void> => {
		const {client} = await import("../jmap/index.js");
		await client.downloadBlobId(blob.blobId, blob.name || "file");
	},
	viewImages,
	viewMedia,
	openTab: (url: string) => void window.open(url, "_blank")
};

/**
 * Open a file in a blob with its default action, for now: images in the image viewer, audio and video in a player,
 * PDF and text in a tab of the browser, and other files are downloaded. Later the file handlers of the modules, like
 * an editor of documents, may open it.
 *
 * @param blob The file
 * @param others The other files that it's shown with, like the attachments of a message: the image viewer browses
 *   through their images
 * @return What it did
 */
export async function openBlob(blob: OpenableBlob, others: OpenableBlob[] = []): Promise<OpenBlobAction> {
	if (isImage(blob)) {
		// in the order they're shown in
		const all = others.some(o => o.blobId === blob.blobId) ? others : [blob, ...others];
		const images = all.filter(isImage);
		const list = await Promise.all(images.map(async b => ({
			url: await openBlobServices.inlineUrl(b.blobId),
			name: b.name || "",
			download: () => void openBlobServices.download(b)
		})));
		openBlobServices.viewImages(list, images.findIndex(b => b.blobId === blob.blobId));
		return "image";
	}
	if (mediaKind(blob.type ?? undefined) ?? mediaKind(blob.name ?? undefined)) {
		openBlobServices.viewMedia(await openBlobServices.inlineUrl(blob.blobId), blob.name ?? undefined, blob.type ?? undefined);
		return "media";
	}
	if (showsInBrowser(blob)) {
		openBlobServices.openTab(await openBlobServices.inlineUrl(blob.blobId));
		return "browser";
	}
	await openBlobServices.download(blob);
	return "download";
}
