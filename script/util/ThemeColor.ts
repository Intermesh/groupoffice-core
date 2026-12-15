/**
 * Sets the theme-color meta tag, the color of the browser bar and the status bar of an installed app, to the color
 * scheme of the page: the dark color, or the primary color that index.php put in data-light-color.
 *
 * Call it when the color scheme changes. Not with a MutationObserver on the classes of the body: iOS restarts an
 * installed app on every navigation then.
 */
export function updateThemeColor(): void {
	const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
	if(!meta?.dataset.lightColor) {
		return;
	}
	const bcl = document.body.classList,
		// "system" follows the device. Read it from the media query, Root may not have toggled the dark class yet.
		dark = bcl.contains("system") ? window.matchMedia("(prefers-color-scheme: dark)").matches : bcl.contains("dark"),
		color = dark ? "#202020" : meta.dataset.lightColor;
	if(meta.content !== color) {
		meta.content = color;
	}
}
