/**
 * The state of an alert at a given time
 *
 * - pending: the trigger time didn't pass yet
 * - due: it should be shown
 * - expired: the stale time passed, for example because the event of a reminder ended. The garbage collection deletes it
 *   on the server.
 */
export type AlertState = 'pending' | 'due' | 'expired';

/**
 * Get the state of an alert at a given time
 *
 * @param alert the trigger and stale time of the alert as they come from the server
 * @param now the time to check
 */
export function alertState(alert: {triggerAt: string, staleAt?: string | null}, now: Date = new Date()): AlertState {
	if(new Date(alert.triggerAt) > now) {
		return 'pending';
	}
	if(alert.staleAt && new Date(alert.staleAt) < now) {
		return 'expired';
	}
	return 'due';
}
