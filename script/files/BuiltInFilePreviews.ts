import {comp, Component} from "@intermesh/goui";
import {MediaKind, mediaKind} from "../components/MediaWindow.js";
import {inlineUrl} from "./BuiltInFileHandlers.js";
import {FileHandlerItem, fileExtension, isViewableImage} from "./FileHandlers.js";
import {FilePreview, FilePreviews, imagePreview} from "./FilePreviews.js";

/** Pixels, enough for a sharp page in a detail panel */
const PDF_WIDTH = 1000;

const isPdf = (item: FileHandlerItem) => item.mediaType === "application/pdf" || fileExtension(item.name) === "pdf";

let pdfjs: Promise<any> | undefined;

/**
 * PDF.js, which is only loaded when there's a PDF to show
 */
function loadPdfjs(): Promise<any> {
	if (!pdfjs) {
		const url = (file: string) => new URL("node_modules/pdfjs-dist/build/" + file, document.baseURI).href;
		pdfjs = import(url("pdf.min.mjs")).then(lib => {
			lib.GlobalWorkerOptions.workerSrc = url("pdf.worker.min.mjs");
			return lib;
		});
		// the next PDF tries again
		pdfjs.catch(() => pdfjs = undefined);
	}
	return pdfjs;
}

/**
 * The first page of a PDF
 */
async function pdfPage(url: string): Promise<Component> {
	const lib = await loadPdfjs();
	const task = lib.getDocument({url: new URL(url, document.baseURI).href, isEvalSupported: false});
	try {
		const page = await (await task.promise).getPage(1);
		const viewport = page.getViewport({scale: PDF_WIDTH / page.getViewport({scale: 1}).width});
		const component = comp({tagName: "canvas"}), canvas = component.el as unknown as HTMLCanvasElement;
		canvas.width = viewport.width;
		canvas.height = viewport.height;
		await page.render({canvasContext: canvas.getContext("2d"), viewport}).promise;
		return component;
	} finally {
		void task.destroy();
	}
}

/**
 * Plays audio or video in the preview. Only its length and first frame load before the user plays it.
 */
function player(kind: MediaKind): FilePreview {
	return {
		id: kind,
		supports: item => (mediaKind(item.mediaType) ?? mediaKind(item.name)) === kind,
		create: (item, target) => {
			const url = inlineUrl(item, target);
			if (!url) {
				return undefined;
			}
			const component = comp({tagName: kind}), media = component.el as HTMLMediaElement;
			media.controls = true;
			media.preload = "metadata";
			media.setAttribute("playsinline", "");
			// a format that this browser can't play
			media.onerror = () => component.hidden = true;
			media.src = url;
			component.on("remove", () => {
				// an element that isn't in the page plays on, and keeps loading
				media.onerror = null;
				media.pause();
				media.removeAttribute("src");
				media.load();
			});
			return component;
		}
	};
}

/**
 * The previews of files. Built in are images, the first page of a PDF, audio and video.
 *
 * @see FilePreviews
 */
export const filePreviews = new FilePreviews([{
	id: "image",
	supports: isViewableImage,
	create: (item, target) => {
		const url = inlineUrl(item, target);
		return url ? imagePreview(url, item.name) : undefined;
	}
}, {
	id: "pdf",
	supports: isPdf,
	create: (item, target) => {
		const url = inlineUrl(item, target);
		return url ? pdfPage(url) : undefined;
	}
},
	player("audio"),
	player("video")
]);
