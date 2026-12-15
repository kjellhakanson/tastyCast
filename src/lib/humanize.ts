/**
 * Turns a piece of text into a sequence of keyboard actions with human-like
 * timing: variable delays, pauses at line ends and after punctuation,
 * occasional "thinking" pauses, and typos that get noticed and corrected.
 *
 * This module is pure (no Raycast / macOS dependencies) so it can be tested.
 */

export type Action =
  | { type: "char"; char: string }
  | { type: "return" }
  | { type: "tab" }
  | { type: "backspace" }
  | { type: "escape" }
  | { type: "pause"; ms: number };

export interface HumanizeOptions {
  /** Average words per minute (a word is 5 characters). */
  wpm: number;
  /** Probability (0..1) that an eligible letter gets mistyped. */
  typoRate: number;
  /** Skip whitespace at the start of each line (for editors that auto-indent). */
  stripIndentation: boolean;
  /** Press Escape before every newline, to dismiss autocomplete popups. */
  escapeBeforeNewline: boolean;
  /** Random source in [0, 1). Defaults to Math.random; inject for tests. */
  random?: () => number;
}

// Physical neighbours on a QWERTY keyboard, used for realistic typos.
const NEIGHBOURS: Record<string, string> = {
  q: "wa",
  w: "qeas",
  e: "wrds",
  r: "etdf",
  t: "ryfg",
  y: "tugh",
  u: "yihj",
  i: "uojk",
  o: "ipkl",
  p: "ol",
  a: "qwsz",
  s: "awedxz",
  d: "serfcx",
  f: "drtgvc",
  g: "ftyhbv",
  h: "gyujnb",
  j: "huikmn",
  k: "jiolm",
  l: "kop",
  z: "asx",
  x: "zsdc",
  c: "xdfv",
  v: "cfgb",
  b: "vghn",
  n: "bhjm",
  m: "njk",
};

const isLetter = (c: string | undefined) => c !== undefined && /^[A-Za-z]$/.test(c);
// Characters that are safe to type past a typo and then backspace over. Brackets
// and quotes are excluded because editors auto-pair them, and backspacing an
// auto-paired opener deletes both halves.
const isSafeFiller = (c: string | undefined) => c !== undefined && /^[A-Za-z0-9 ]$/.test(c);
const isShifted = (c: string) => /^[A-Z~!@#$%^&*()_+{}|:"<>?]$/.test(c);
const isSymbol = (c: string) => /^[^A-Za-z\s]$/.test(c);

export function humanize(input: string, options: HumanizeOptions): Action[] {
  const rnd = options.random ?? Math.random;
  const text = Array.from(input.replace(/\r\n?/g, "\n"));
  const baseMs = 60000 / (Math.max(options.wpm, 1) * 5);
  const actions: Action[] = [];

  const rand = (min: number, max: number) => min + rnd() * (max - min);
  // Log-normal-ish jitter around 1.0: mostly close, occasionally slow.
  const jitter = () => Math.exp((rnd() + rnd() + rnd() - 1.5) * 0.45);
  const pause = (ms: number) => actions.push({ type: "pause", ms: Math.max(10, Math.round(ms)) });

  const delayBefore = (c: string, prev: string | undefined, inIndent: boolean) => {
    let m = jitter();
    if (inIndent)
      m *= 0.35; // indentation is a quick burst
    else if (c === prev) m *= 0.75; // repeated keys are fast
    if (isShifted(c)) m *= 1.3;
    else if (isSymbol(c)) m *= 1.25;
    if (prev === " " && !inIndent) m *= 1.15; // small gap between words
    if (prev && /[.,;:)]/.test(prev)) m *= 1.3;
    if (prev === "\n") m *= rand(1.5, 3); // look at the next line
    let ms = baseMs * m;
    if (rnd() < 0.012) ms += rand(300, 1100); // brief hesitation
    return Math.max(15, ms);
  };

  const emit = (c: string) => {
    if (c === "\n") {
      if (options.escapeBeforeNewline) {
        actions.push({ type: "escape" });
        pause(rand(30, 70));
      }
      actions.push({ type: "return" });
    } else if (c === "\t") actions.push({ type: "tab" });
    else actions.push({ type: "char", char: c });
  };

  const matchCase = (orig: string, c: string) => (orig === orig.toUpperCase() ? c.toUpperCase() : c);

  let prev: string | undefined;
  let atLineStart = true;
  let i = 0;
  let suppressTypoAt = -1;

  while (i < text.length) {
    const c = text[i];
    const inIndent: boolean = atLineStart && (c === " " || c === "\t");

    if (inIndent && options.stripIndentation) {
      i++;
      continue;
    }

    pause(delayBefore(c, prev, inIndent));

    const canTypo = options.typoRate > 0 && i !== suppressTypoAt && isLetter(c) && rnd() < options.typoRate;
    if (canTypo) {
      const kind = rnd();
      const next = text[i + 1];
      let wrong: string[];
      let consumed: number;

      if (kind < 0.12) {
        // Doubled key: "thhe" -> notice right away, remove the extra one.
        emit(c);
        pause(baseMs * jitter() * 0.6);
        emit(c);
        pause(rand(180, 420));
        actions.push({ type: "backspace" });
        prev = c;
        atLineStart = false;
        i++;
        continue;
      } else if (kind < 0.3 && isLetter(next) && next !== c) {
        // Transposition: "teh" instead of "the".
        wrong = [next, c];
        consumed = 2;
      } else {
        // Neighbouring key.
        const pool = NEIGHBOURS[c.toLowerCase()];
        wrong = [matchCase(c, pool[Math.floor(rnd() * pool.length)])];
        consumed = 1;
      }

      wrong.forEach((w, k) => {
        if (k > 0) pause(baseMs * jitter() * 0.8);
        emit(w);
      });

      // Sometimes the mistake is noticed only after a few more characters.
      let extra = 0;
      if (rnd() < 0.45) {
        const want = 1 + Math.floor(rnd() * 3);
        while (extra < want && isSafeFiller(text[i + consumed + extra])) {
          pause(baseMs * jitter());
          emit(text[i + consumed + extra]);
          extra++;
        }
      }

      // Notice, then backspace in a quick burst and retype from the error.
      pause(rand(200, 550));
      const erase = wrong.length + extra;
      for (let k = 0; k < erase; k++) {
        if (k > 0) pause(rand(45, 95));
        actions.push({ type: "backspace" });
      }
      pause(rand(90, 220));
      suppressTypoAt = i;
      prev = undefined;
      continue; // retype text[i] normally
    }

    emit(c);
    prev = c;
    atLineStart = c === "\n" ? true : atLineStart && inIndent;
    i++;
  }

  return actions;
}

/** Total time an action list takes, in milliseconds (pauses only). */
export function estimateDurationMs(actions: Action[]): number {
  return actions.reduce((sum, a) => sum + (a.type === "pause" ? a.ms : 0), 0);
}

/** Applies a list of actions to a string buffer, to verify the end result. */
export function simulate(actions: Action[]): string {
  const out: string[] = [];
  for (const a of actions) {
    if (a.type === "char") out.push(a.char);
    else if (a.type === "return") out.push("\n");
    else if (a.type === "tab") out.push("\t");
    else if (a.type === "backspace") out.pop();
  }
  return out.join("");
}
