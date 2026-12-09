import {Mask} from "@intermesh/goui";

/**
 * The loading spinner of GroupOffice: its icon, a group of three people of which the heads bounce one by one and then
 * pause. The style is in style/_spinner.scss.
 *
 * Imported first by index.ts, so it is set before the first mask shows.
 */
Mask.spinnerHtml = '<svg class="go-spinner" viewBox="0 0 43 43" aria-hidden="true">' +
	// frame
	'<path d="M9.73,2.93a6.81,6.81,0,0,0-6.8,6.8V33.27a6.82,6.82,0,0,0,6.8,6.81H33.27a6.82,6.82,0,0,0,6.81-6.81V9.73a6.82,6.82,0,0,0-6.81-6.8ZM33.27,43H9.73A9.74,9.74,0,0,1,0,33.27V9.73A9.75,9.75,0,0,1,9.73,0H33.27A9.74,9.74,0,0,1,43,9.73V33.27A9.73,9.73,0,0,1,33.27,43"/>' +
	// bodies
	'<rect x="9.62" y="19.33" width="5.89" height="13.21" rx="2.4"/>' +
	'<rect x="18.53" y="19.33" width="5.94" height="13.21" rx="2.4"/>' +
	'<rect x="27.49" y="19.33" width="5.95" height="13.21" rx="2.4"/>' +
	// heads
	'<circle class="head" cx="12.54" cy="14" r="3.58"/>' +
	'<circle class="head" cx="21.5" cy="14" r="3.58"/>' +
	'<circle class="head" cx="30.42" cy="14" r="3.58"/>' +
	'</svg>';
