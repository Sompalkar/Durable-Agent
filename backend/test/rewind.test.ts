/**
 * Reading the workspace as it was, and putting it back.
 *
 * The workspace is a table where every write leaves a revision behind, so the
 * state at any past moment is a query rather than a snapshot someone had to
 * remember to take. These tests run the real SQL — against node's own SQLite
 * rather than a stub, because the interesting part *is* the query.
 */

import { strict as assert } from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { WorkspaceFileSystem } from '../src/workspace/filesystem';

/**
 * The slice of Cloudflare's SqlStorage that the workspace actually uses:
 * `exec(query, ...bindings)` returning something with `toArray()`.
 */
function sqlStorage(): SqlStorage {
	const db = new DatabaseSync(':memory:');
	return {
		exec(query: string, ...bindings: unknown[]) {
			const statement = db.prepare(query);
			// Only reads return rows; `all` on a write is an error in node:sqlite.
			const isRead = /^\s*SELECT/i.test(query);
			const rows = isRead
				? (statement.all(...(bindings as never[])) as unknown[])
				: (statement.run(...(bindings as never[])), []);
			return { toArray: () => rows };
		},
	} as unknown as SqlStorage;
}

/** Timestamps have to be distinct, and Date.now() is not under our control. */
function at(fs: WorkspaceFileSystem, write: () => void): number {
	write();
	const now = Date.now();
	while (Date.now() === now) {
		// Spin until the clock moves, so "before" and "after" cannot collide.
	}
	void fs;
	return Date.now();
}

test('a snapshot holds the contents each file had at that moment', () => {
	const fs = new WorkspaceFileSystem(sqlStorage());

	const cutoff = at(fs, () => {
		fs.write('/a.txt', 'first');
		fs.write('/b.txt', 'kept');
	});

	fs.write('/a.txt', 'second');

	const snapshot = new Map(fs.snapshotAt(cutoff).map((f) => [f.path, f.content]));
	assert.equal(snapshot.get('/a.txt'), 'first');
	assert.equal(snapshot.get('/b.txt'), 'kept');
});

test('a file that did not exist yet is absent from the snapshot', () => {
	const fs = new WorkspaceFileSystem(sqlStorage());

	const cutoff = at(fs, () => fs.write('/old.txt', 'here'));
	fs.write('/new.txt', 'added later');

	const paths = fs.snapshotAt(cutoff).map((f) => f.path);
	assert.deepEqual(paths, ['/old.txt']);
});

test('a rewind reverts edits and removes what was created since', () => {
	const fs = new WorkspaceFileSystem(sqlStorage());

	const cutoff = at(fs, () => fs.write('/keep.txt', 'original'));
	fs.write('/keep.txt', 'edited');
	fs.write('/added.txt', 'new');

	const result = fs.rewindTo(cutoff);

	assert.deepEqual(result.restored, ['/keep.txt']);
	assert.deepEqual(result.removed, ['/added.txt']);
	assert.equal(fs.read('/keep.txt').content, 'original');
	assert.throws(() => fs.read('/added.txt'));
});

test('a rewind brings back a file that was deleted since', () => {
	const fs = new WorkspaceFileSystem(sqlStorage());

	const cutoff = at(fs, () => fs.write('/gone.txt', 'still here'));
	fs.delete('/gone.txt');

	const result = fs.rewindTo(cutoff);

	assert.deepEqual(result.restored, ['/gone.txt']);
	assert.equal(fs.read('/gone.txt').content, 'still here');
});

test('a file deleted before the cutoff stays deleted', () => {
	const fs = new WorkspaceFileSystem(sqlStorage());

	fs.write('/gone.txt', 'briefly');
	const cutoff = at(fs, () => fs.delete('/gone.txt'));
	fs.write('/other.txt', 'later');

	fs.rewindTo(cutoff);

	// It was already gone at that moment, so bringing it back would restore a
	// state the workspace was never in.
	assert.throws(() => fs.read('/gone.txt'));
});

test('a recreated file does not reuse version numbers', () => {
	const fs = new WorkspaceFileSystem(sqlStorage());

	fs.write('/file.txt', 'v1');
	fs.delete('/file.txt');
	const recreated = fs.write('/file.txt', 'fresh');

	// Restarting at 1 would collide with the revision already on record, and
	// "restore version 1" would then be ambiguous.
	assert.ok(recreated.version > 1, `expected a fresh version, got ${recreated.version}`);
	assert.equal(fs.read('/file.txt').content, 'fresh');
});

test('a deletion marker is not offered as a version to restore', () => {
	const fs = new WorkspaceFileSystem(sqlStorage());

	fs.write('/file.txt', 'content');
	fs.delete('/file.txt');
	fs.write('/file.txt', 'back');

	for (const revision of fs.history('/file.txt')) {
		assert.notEqual(revision.summary, 'deleted');
	}
});

test('a rewind is itself a write, so history survives and undo is symmetric', () => {
	const fs = new WorkspaceFileSystem(sqlStorage());

	const cutoff = at(fs, () => fs.write('/file.txt', 'v1'));
	const afterEdit = at(fs, () => fs.write('/file.txt', 'v2'));

	fs.rewindTo(cutoff);
	assert.equal(fs.read('/file.txt').content, 'v1');

	// The edit was never erased, so rewinding to a point after it puts it back.
	fs.rewindTo(afterEdit);
	assert.equal(fs.read('/file.txt').content, 'v2');

	const history = fs.history('/file.txt');
	assert.ok(history.length >= 3, 'every version is still on record');
});

test('an untouched file is left alone rather than rewritten', () => {
	const fs = new WorkspaceFileSystem(sqlStorage());

	const cutoff = at(fs, () => fs.write('/quiet.txt', 'same'));
	fs.write('/noisy.txt', 'new');

	const before = fs.read('/quiet.txt').version;
	fs.rewindTo(cutoff);

	assert.equal(fs.read('/quiet.txt').version, before, 'no pointless revision');
});
