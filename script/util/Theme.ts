import {User} from "../auth/index.js";

/**
 * Applies the theme of the user. The "Compact" theme is the "compact" class on the html element, which sets a smaller
 * --density, the root font size. Call it before the old framework starts, because that reads the density from the
 * root font size.
 *
 * index.php sets the class from local storage when the page starts, otherwise the page shrinks after logging in.
 *
 * @param user The logged-in user
 */
export function applyTheme(user: User): void {
	const theme = user.theme ?? "Paper";
	document.documentElement.classList.toggle("compact", theme === "Compact");
	localStorage.setItem("theme", theme);
}
