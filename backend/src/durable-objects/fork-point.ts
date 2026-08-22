/**
 * Finding the same moment in two tables.
 *
 * A session records its conversation twice: `transcript` renders it for the UI,
 * `messages` feeds it to the model. The two have no ids in common, so taking a
 * session back to a point means locating that point in both.
 *
 * Every turn appends exactly one user message to each, which makes the nth user
 * message the same event on both sides. That correspondence is the only thing
 * holding this together, so it is worth stating — and testing — on its own.
 */

/** A point both tables can be truncated at. */
export interface ForkPoint {
	/** When the turn began, used to read the workspace as it stood. */
	timestamp: number;
	/** First row of the model's context to drop. */
	contextCutoff: number;
}

export function resolveForkPoint(options: {
	/** The transcript row being rewound to, if it exists. */
	target: { role: string; createdAt: number } | undefined;
	/** How many user messages come before it in the transcript. */
	precedingUserMessages: number;
	/** Ids of the user rows in the model's context table, in order. */
	contextUserIds: number[];
}): ForkPoint | null {
	// Only a message the user sent is a point the conversation could restart
	// from. Rewinding into the middle of the agent's own reply would leave a
	// turn half-undone.
	if (!options.target || options.target.role !== 'user') return null;

	const cutoff = options.contextUserIds[options.precedingUserMessages];
	// The two tables disagree, which should not happen. Refusing is the only
	// safe answer: truncating on a guess corrupts the context the model is
	// resent on every turn, and the damage would surface much later.
	if (cutoff === undefined) return null;

	return { timestamp: options.target.createdAt, contextCutoff: cutoff };
}
