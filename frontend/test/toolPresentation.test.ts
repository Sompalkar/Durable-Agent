/**
 * How a tool call is turned into a line of English.
 *
 * The subtle half is the right-hand note. A tool's summary is written to stand
 * alone ("wrote /src/queue.ts"), but the row already shows the verb and the
 * file, so printed raw it reads "Wrote queue.ts wrote /src/queue.ts". These
 * pin down what survives that trimming and what must not be trimmed.
 */

import { strict as assert } from "node:assert";
import { test } from "node:test";
import { describeTool, panelIsRedundant, toolMeta } from "../src/lib/toolPresentation";

test("a file write reads as a verb and a basename", () => {
  const write = describeTool("write_file", { path: "/src/queue.ts" });
  assert.equal(write.done, "Wrote");
  assert.equal(write.running, "Writing");
  assert.equal(write.target, "queue.ts");
  assert.equal(write.full, "/src/queue.ts");
  assert.equal(write.panel, "diff");
});

test("a command keeps its whole command line", () => {
  const run = describeTool("run_command", { command: "npm test -- --watch" });
  assert.equal(run.target, "npm test -- --watch");
  assert.equal(run.panel, "terminal");
  assert.equal(run.mono, true);
});

test("an unknown tool still gets a readable row", () => {
  const unknown = describeTool("some_new_tool", {});
  assert.equal(unknown.done, "Ran");
  assert.equal(unknown.target, "some new tool");
});

test("a note that only repeats the row is dropped", () => {
  const write = describeTool("write_file", { path: "/src/queue.ts" });
  assert.equal(toolMeta("wrote /src/queue.ts", write), null);

  const edit = describeTool("edit_file", { path: "/a/b.ts" });
  assert.equal(toolMeta("edited /a/b.ts", edit), null);
});

test("the detail inside a note survives the trimming", () => {
  const read = describeTool("read_file", { path: "/src/queue.ts" });
  assert.equal(toolMeta("read /src/queue.ts (295 bytes)", read), "295 bytes");
});

test("a parenthetical joined to a word is not mistaken for the detail", () => {
  // "1 match(es)" must not reduce to "es". The space before the bracket is
  // what separates a detail from a plural suffix.
  const grep = describeTool("grep_files", { pattern: "enqueue" });
  assert.equal(toolMeta("1 match(es)", grep), "1 match(es)");
});

test("a note with no path to strip is kept as it stands", () => {
  const run = describeTool("run_command", { command: "npm test" });
  assert.equal(toolMeta("exit 0", run), "exit 0");
});

test("prose belongs in the panel, not on the row", () => {
  const recall = describeTool("recall", {});
  const long = "Recalled eleven memories about the user and their preferences across sessions";
  assert.equal(toolMeta(long, recall), null);
});

test("no summary means no note", () => {
  const read = describeTool("read_file", { path: "/a.ts" });
  assert.equal(toolMeta(undefined, read), null);
  assert.equal(toolMeta("   ", read), null);
});

test("a row whose arguments only echo it offers nothing to open", () => {
  const grep = describeTool("grep_files", { pattern: "enqueue" });
  assert.equal(panelIsRedundant({ pattern: "enqueue" }, grep), true);

  const list = describeTool("list_files", {});
  assert.equal(panelIsRedundant({}, list), true);
});

test("a long value is worth opening even when the row shows it", () => {
  // The row truncates it, so the panel is the only place to read it in full.
  const long = "a".repeat(120);
  const remember = describeTool("remember", { content: long });
  assert.equal(panelIsRedundant({ content: long }, remember), false);
});

test("a diff and a terminal are never treated as redundant", () => {
  const write = describeTool("write_file", { path: "/a.ts" });
  assert.equal(panelIsRedundant({ path: "/a.ts" }, write), false);

  const run = describeTool("run_command", { command: "ls" });
  assert.equal(panelIsRedundant({ command: "ls" }, run), false);
});
