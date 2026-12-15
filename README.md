# Human Typer (Raycast extension)

Types whatever text is on your clipboard into the frontmost app, as if a person were typing it.
It's built for code: newlines, tabs, brackets, quotes, backslashes and other symbols are all supported.
Everything is sent as simulated key presses; nothing is pasted.

- **Variable timing**: per-key jitter, faster bursts for repeated keys and indentation, slower shifted symbols,
  short pauses between words, longer ones at the start of a new line, and the odd hesitation.
- **Typos that get corrected**: neighbouring-key slips, swapped letters and doubled keys. Some are caught at once,
  others a few characters later. Each is backspaced and retyped. The final text always matches the clipboard exactly.
- **Decent speed**: 60–180 WPM, 100 WPM by default.

## Commands

| Command | What it does |
| --- | --- |
| **Type Clipboard** | Waits for the start delay (1 s by default), then types the clipboard into the focused window. |
| **Stop Typing** | Aborts a typing run. Give it a hotkey so you can stop typing quickly. |

## Install (local development)

```bash
npm install
```

```bash
npm run dev
```

`npm run dev` imports the extension into Raycast. Then:

1. Give Raycast Accessibility access: **System Settings → Privacy & Security → Accessibility → Raycast**.
2. Optionally assign hotkeys to *Type Clipboard* and *Stop Typing* in Raycast settings → Extensions.

## Preferences

| Preference | Default | Notes |
| --- | --- | --- |
| Typing Speed | Fast (100 WPM) | Average speed. Pauses and corrections are included. |
| Typos | Sometimes (2%) | Chance per letter. Only letters are mistyped. |
| Skip leading whitespace | off | Turn this on for editors that auto-indent (VS Code, JetBrains, Xcode). Otherwise indentation gets doubled. |
| Press Escape before each newline | off | Closes autocomplete popups so Return doesn't accept a suggestion. Don't use it in Vim. |
| Start Delay | 1 s | Time to release the hotkey and focus the right window. |

## Tips for typing code into an IDE

IDEs "help" while you type, and that can garble typed code. For a clean result:

- **Auto-indent**: enable *Skip leading whitespace*.
- **Auto-closing brackets and quotes**: if extra `)`, `}` or `"` appear, turn auto-closing off.
  In VS Code, set `"editor.autoClosingBrackets": "never"` and `"editor.autoClosingQuotes": "never"`.
- **Autocomplete on Enter**: enable *Press Escape before each newline*,
  or set `"editor.acceptSuggestionOnEnter": "off"` in VS Code.
- A plain text editor, a terminal heredoc or a browser textarea will type the text verbatim.

## How it works

`src/lib/humanize.ts` turns the text into a list of keystrokes, backspaces and pauses. It's pure TypeScript and
covered by tests. `src/lib/applescript.ts` renders that list into one AppleScript, and `osascript` runs it through
System Events:

- Every character is a simulated key press. Nothing is pasted, and the clipboard is only read, never changed.
- Characters are sent with `keystroke`, which maps them through your current keyboard layout,
  so `{ } [ ] \ |` work on non-US layouts, and `æ ø å` work on a Danish layout.
- Return, Tab, Backspace and Escape are sent as key codes.
- Limitation: a character that your keyboard layout has no key for (for example emoji or `→`) can't be typed
  as a key press, so it may come out wrong or be skipped.

```bash
npm test
```

`npm test` runs the type check and the unit tests.
