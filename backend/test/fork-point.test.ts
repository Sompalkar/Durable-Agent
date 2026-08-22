/**
 * Lining up the two tables that record the same conversation.
 *
 * Getting this wrong truncates the model's context in the wrong place, and the
 * damage does not show up until a later turn is sent with a broken history —
 * far from the code that caused it.
 */

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { isUserTurn, resolveForkPoint } from '../src/durable-objects/fork-point';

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

// --- telling a typed message from a tool result -----------------------------

test('a typed message is a user turn; a tool result is not', () => {
	// Both are stored with role "user". Only the shape of the content differs,
	// and counting a tool result as a turn shifts every boundary after it — the
	// cut then lands mid-turn and orphans a tool_use with no result.
	assert.equal(isUserTurn(JSON.stringify('fix the tests')), true);
	assert.equal(
		isUserTurn(
			JSON.stringify([{ type: 'tool_result', tool_use_id: 'x', content: 'ok' }]),
		),
		false,
	);
});

test('an unparseable context row is not counted as a turn', () => {
	assert.equal(isUserTurn('not json'), false);
});

test('a turn with tool calls does not shift the boundary', () => {
	// Context rows: [1] typed, [2] assistant+tool_use, [3] tool_result,
	// [4] assistant, [5] typed. Only 1 and 5 are turns.
	const point = resolveForkPoint({
		target: { role: 'user', createdAt: 900 },
		precedingUserMessages: 1,
		contextUserIds: [1, 5],
	});

	assert.equal(point?.contextCutoff, 5, 'cuts at the second typed message, not the tool result');
});
