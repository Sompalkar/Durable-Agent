/**
 * Lining up the two tables that record the same conversation.
 *
 * Getting this wrong truncates the model's context in the wrong place, and the
 * damage does not show up until a later turn is sent with a broken history —
 * far from the code that caused it.
 */

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { resolveForkPoint } from '../src/durable-objects/fork-point';

test('the nth user message maps to the nth user row of the context', () => {
	const point = resolveForkPoint({
		target: { role: 'user', createdAt: 5_000 },
		precedingUserMessages: 2,
		contextUserIds: [1, 4, 9, 14],
	});

	assert.deepEqual(point, { timestamp: 5_000, contextCutoff: 9 });
});

test('the first message cuts everything', () => {
	const point = resolveForkPoint({
		target: { role: 'user', createdAt: 100 },
		precedingUserMessages: 0,
		contextUserIds: [1, 4, 9],
	});

	assert.equal(point?.contextCutoff, 1);
});

test('an assistant message is not a point to restart from', () => {
	const point = resolveForkPoint({
		target: { role: 'assistant', createdAt: 5_000 },
		precedingUserMessages: 1,
		contextUserIds: [1, 4],
	});

	assert.equal(point, null);
});

test('a message that does not exist resolves to nothing', () => {
	assert.equal(
		resolveForkPoint({
			target: undefined,
			precedingUserMessages: 0,
			contextUserIds: [1],
		}),
		null,
	);
});

test('tables that disagree refuse rather than guess', () => {
	// The transcript says this is the third user message; the context only ever
	// recorded two. Truncating anywhere here would be a guess.
	const point = resolveForkPoint({
		target: { role: 'user', createdAt: 5_000 },
		precedingUserMessages: 2,
		contextUserIds: [1, 4],
	});

	assert.equal(point, null);
});
