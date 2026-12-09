import {Component} from "@intermesh/goui";

/**
 * Show a child of a "hbox mobile-cards" container on small devices
 *
 * On small devices only the child with the "active" class shows, like the menu or a page of the settings. On larger
 * devices all children show side by side and the class changes nothing.
 *
 * @param card The child of the container to show
 */
export function activateCard(card: Component) {
	card.parent?.items.forEach(c => c.el.classList.toggle("active", c === card));
}
