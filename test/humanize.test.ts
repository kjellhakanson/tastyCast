import { test } from "node:test";
import assert from "node:assert/strict";
import { humanize, simulate, estimateDurationMs } from "../src/lib/humanize.ts";
import { toAppleScript } from "../src/lib/applescript.ts";

// Small deterministic PRNG (mulberry32).
function seeded(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CODE = `function greet(name: string): string {
\tconst msg = \`Hello, \${name}!\`; // "quoted" & 'single'
    if (a[0] <= b || c != d) { return x ?? y; }
    path = "C:\\\\Users\\\\me"; ~^%$#@|
}
Unicode: æøå → 🚀
`;

const base = { wpm: 100, typoRate: 0, stripIndentation: false, escapeBeforeNewline: false };

test("types the text exactly without typos", () => {
  assert.equal(simulate(humanize(CODE, { ...base, random: seeded(1) })), CODE);
});

test("typos are always corrected", () => {
  for (let seed = 0; seed < 300; seed++) {
    const actions = humanize(CODE, { ...base, typoRate: 0.3, random: seeded(seed) });
    assert.equal(simulate(actions), CODE, `seed ${seed}`);
  }
});

test("typos actually happen at high rates", () => {
  const actions = humanize(CODE, { ...base, typoRate: 0.3, random: seeded(7) });
  assert.ok(actions.some((a) => a.type === "backspace"));
});

test("CRLF is normalised to newlines", () => {
  assert.equal(simulate(humanize("a\r\nb\rc", { ...base, random: seeded(2) })), "a\nb\nc");
});

test("stripIndentation drops leading whitespace only", () => {
  const out = simulate(humanize("if x:\n    y = 1  \n\tz\n", { ...base, stripIndentation: true, random: seeded(3) }));
  assert.equal(out, "if x:\ny = 1  \nz\n");
});

test("escapeBeforeNewline presses escape before return", () => {
  const actions = humanize("a\nb", { ...base, escapeBeforeNewline: true, random: seeded(4) });
  const keys = actions.filter((a) => a.type !== "pause").map((a) => a.type);
  assert.deepEqual(keys, ["char", "escape", "return", "char"]);
});

test("speed is roughly the requested WPM", () => {
  const text = "the quick brown fox jumps over the lazy dog ".repeat(20);
  const ms = estimateDurationMs(humanize(text, { ...base, random: seeded(5) }));
  const wpm = text.length / 5 / (ms / 60000);
  assert.ok(wpm > 70 && wpm < 110, `got ${wpm.toFixed(0)} WPM`);
});

test("300 WPM is roughly 300 WPM", () => {
  const text = "the quick brown fox jumps over the lazy dog ".repeat(20);
  const ms = estimateDurationMs(humanize(text, { ...base, wpm: 300, random: seeded(8) }));
  const wpm = text.length / 5 / (ms / 60000);
  assert.ok(wpm > 220 && wpm < 330, `got ${wpm.toFixed(0)} WPM`);
});

test("AppleScript escapes quotes and backslashes, types non-ASCII as key presses", () => {
  const script = toAppleScript(humanize('"\\é\n', { ...base, random: seeded(6) }));
  assert.match(script, /keystroke "\\""/);
  assert.match(script, /keystroke "\\\\"/);
  assert.match(script, /keystroke "é"/);
  assert.match(script, /key code 36/);
  assert.doesNotMatch(script, /clipboard/);
});

test("keepFocus captures the target after the start delay and refocuses before each key", () => {
  const actions = humanize("ab\n", { ...base, random: seeded(9) });
  const script = toAppleScript(actions, { startDelayMs: 1000, keepFocus: true });
  const keys = actions.filter((a) => a.type !== "pause").length;
  assert.equal(script.match(/my ensureFocus\(\)/g)?.length, keys);
  assert.ok(script.indexOf("delay 1.000") < script.indexOf("set targetProc"));
  assert.doesNotMatch(toAppleScript(actions), /ensureFocus/);
});

test("native plan carries characters, key codes and pauses", async () => {
  const { toNativePlan } = await import("../src/lib/native-plan.ts");
  const actions = humanize("_~a\n", { ...base, escapeBeforeNewline: true, random: seeded(10) });
  const plan = JSON.parse(toNativePlan(actions, { startDelayMs: 500, keepFocus: true }));
  assert.equal(plan.startDelayMs, 500);
  assert.equal(plan.keepFocus, true);
  assert.equal(plan.background, false);
  assert.equal(plan.targetBundleId, "");
  assert.equal(
    JSON.parse(toNativePlan(actions, { startDelayMs: 0, keepFocus: false, background: true })).background,
    true,
  );
  const keys = plan.actions.filter((a: { t: string }) => a.t !== "p");
  assert.deepEqual(keys, [
    { t: "c", c: "_" },
    { t: "c", c: "~" },
    { t: "c", c: "a" },
    { t: "k", k: 53 },
    { t: "k", k: 36 },
  ]);
});
