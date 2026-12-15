import type { Action } from "./humanize";

const KEY_CODES = { return: 36, tab: 48, backspace: 51, escape: 53 } as const;

/** Printable ASCII can be typed with `keystroke`; everything else is pasted. */
const isPlainAscii = (c: string) => c.length === 1 && c.charCodeAt(0) >= 0x20 && c.charCodeAt(0) <= 0x7e;

const quote = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

/**
 * Renders actions as a single AppleScript that drives System Events.
 * Characters outside printable ASCII (emoji, arrows, ...) are inserted through
 * the clipboard, which is restored to `restoreClipboard` at the end.
 */
export function toAppleScript(actions: Action[], restoreClipboard: string): string {
  const lines: string[] = [];
  let pendingMs = 0;
  let usedClipboard = false;

  const flushPause = () => {
    if (pendingMs > 0) lines.push(`  delay ${(pendingMs / 1000).toFixed(3)}`);
    pendingMs = 0;
  };

  for (const a of actions) {
    if (a.type === "pause") {
      pendingMs += a.ms;
      continue;
    }
    flushPause();
    switch (a.type) {
      case "char":
        if (isPlainAscii(a.char)) {
          lines.push(`  keystroke ${quote(a.char)}`);
        } else {
          usedClipboard = true;
          lines.push(`  set the clipboard to ${quote(a.char)}`);
          lines.push(`  delay 0.03`);
          lines.push(`  keystroke "v" using command down`);
          lines.push(`  delay 0.05`);
        }
        break;
      case "return":
      case "tab":
      case "backspace":
      case "escape":
        lines.push(`  key code ${KEY_CODES[a.type]}`);
        break;
    }
  }
  flushPause();

  const restore = usedClipboard ? [`set the clipboard to ${quote(restoreClipboard)}`] : [];
  return ['tell application "System Events"', ...lines, "end tell", ...restore, ""].join("\n");
}
