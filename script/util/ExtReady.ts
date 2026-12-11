/**
 * Runs a function when ExtJS is ready.
 *
 * Ext.onReady() fires all its listeners again when the document is already ready. Called from one of these listeners,
 * it calls that listener again, and again, until the stack overflows. So the function runs directly when Ext is ready.
 *
 * @param fn
 * @param delay Run it after the other ready listeners, when Ext isn't ready yet
 */
export function onExtReady(fn: () => void, delay = false) {
	if (Ext.isReady) {
		fn();
	} else {
		Ext.onReady(fn, undefined, delay ? {delay: 0} : undefined);
	}
}
