import {Component} from "@intermesh/goui";

/**
 * Make a child of a container the active one, and show it when it was hidden
 *
 * Containers decide what "active" means on small devices:
 * - In a "hbox mobile-cards" container only the active child shows, like the menu or a page of the settings.
 * - In a "main-3-col" or "slide-out-west" container the active west or east panel slides over the rest, see
 *   {@link SlideOutWest} and {@link MainThreeColumnPanel}.
 *
 * On larger devices all children show side by side and the class changes nothing.
 *
 * @param card The child of the container
 */
export function activateCard(card: Component) {
	if(card.hidden) {
		card.hidden = false;
		card.saveState();
	}
	card.parent?.items.forEach(c => c.el.classList.toggle("active", c === card));
}
