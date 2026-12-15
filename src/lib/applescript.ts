import type { Action } from "./humanize";

const KEY_CODES = { return: 36, tab: 48, backspace: 51, escape: 53 } as const;

const quote = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

/**
 * Renders actions as a single AppleScript that drives System Events. Every
 * character is sent as a simulated key press (`keystroke`), which System Events
 * maps through the current keyboard layout, so `{`, `|`, `æ` etc. work on any
 * layout that has them. Nothing goes through the clipboard.
 */
export function toAppleScript(actions: Action[]): string {
  const lines: string[] = [];
  let pendingMs = 0;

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
        lines.push(`  keystroke ${quote(a.char)}`);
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

  return ['tell application "System Events"', ...lines, "end tell", ""].join("\n");
}
