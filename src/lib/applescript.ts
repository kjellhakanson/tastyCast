import type { Action } from "./humanize";

const KEY_CODES = { return: 36, tab: 48, backspace: 51, escape: 53 } as const;

const quote = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

export interface ScriptOptions {
  /** Wait this long before anything else, so the user can release the hotkey. */
  startDelayMs?: number;
  /**
   * Remember the app and window that are frontmost when typing starts. If focus moves away
   * before a key press, bring them back first, so every key lands in the starting window.
   */
  keepFocus?: boolean;
}

// Records the frontmost app and its front window's title.
const CAPTURE_TARGET = `tell application "System Events"
  set targetProc to first process whose frontmost is true
  try
    set targetWin to name of window 1 of targetProc
  on error
    set targetWin to ""
  end try
end tell`;

// Only the app's focus is checked on each key press: window titles change while typing
// (an editor's "unsaved" marker, for example), so the window is raised by title only
// when the app itself has to be brought back.
const ENSURE_FOCUS_HANDLER = `on ensureFocus()
  global targetProc, targetWin
  tell application "System Events"
    try
      set p to targetProc
      if frontmost of p is false then
        set frontmost of p to true
        delay 0.15
        if targetWin is not "" then
          try
            perform action "AXRaise" of (first window of p whose name is targetWin)
          end try
        end if
        delay 0.15
      end if
    end try
  end tell
end ensureFocus`;

/**
 * Renders actions as a single AppleScript that drives System Events. Every
 * character is sent as a simulated key press (`keystroke`), which System Events
 * maps through the current keyboard layout, so `{`, `|`, `æ` etc. work on any
 * layout that has them. Nothing goes through the clipboard.
 */
export function toAppleScript(actions: Action[], options: ScriptOptions = {}): string {
  const lines: string[] = [];
  let pendingMs = 0;
  const focus = options.keepFocus ? ["  my ensureFocus()"] : [];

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
    lines.push(...focus);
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

  const startDelay = options.startDelayMs ? [`delay ${(options.startDelayMs / 1000).toFixed(3)}`] : [];
  const prelude = options.keepFocus
    ? ["global targetProc, targetWin", ENSURE_FOCUS_HANDLER, "", ...startDelay, CAPTURE_TARGET]
    : startDelay;
  return [...prelude, 'tell application "System Events"', ...lines, "end tell", ""].join("\n");
}
