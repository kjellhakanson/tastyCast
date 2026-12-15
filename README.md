# Human Typer (Tinycast / Raycast extension)

Types whatever text is on your clipboard into the frontmost app, as if a person were typing it.
It's a Raycast-format extension, so it runs in [Tinycast](https://tinycast.dev) as well as in Raycast.
It's built for code: newlines, tabs, brackets, quotes, backslashes and other symbols are all supported.
Everything is sent as simulated key presses; nothing is pasted.

- **Variable timing**: per-key jitter, faster bursts for repeated keys and indentation, slower shifted symbols,
  short pauses between words, longer ones at the start of a new line, and the odd hesitation.
- **Typos that get corrected**: neighbouring-key slips, swapped letters and doubled keys. Some are caught at once,
  others a few characters later. Each is backspaced and retyped. The final text always matches the clipboard exactly.
- **Decent speed**: 60–300 WPM, 100 WPM by default.

## Commands

| Command | What it does |
| --- | --- |
| **Type Clipboard** | Waits for the start delay (1 s by default), then types the clipboard into the focused window. |
| **Stop Typing** | Aborts a typing run. Give it a hotkey so you can stop typing quickly. |

## Install in Tinycast

Tinycast runs Raycast extensions. First, turn extensions on:
**Tinycast Settings → Extensions**, then confirm.

Then use either of the two routes below.

### Option A: install from GitHub (simplest)

Tinycast downloads the extension and builds it on your Mac.
That needs Node.js and a package manager (npm, pnpm, Yarn or Bun) installed, for example `brew install node`.

1. Open **Settings → Extensions → Install New → Install from GitHub**.
2. Enter `kjellhakanson/tastyCast` and install.

To update later, install it from GitHub again.

### Option B: build it yourself and add the folder

```bash
git clone https://github.com/kjellhakanson/tastyCast.git
```

```bash
cd tastyCast
```

```bash
npm install
```

```bash
npx ray build -e dist -o build
```

Then open **Settings → Extensions → Install New → Add from folder** and pick the `tastyCast/build` folder.
To update later, run `git pull`, then the build command, then add the folder again.

### After installing (both options)

1. Give Tinycast Accessibility access, so it can send key presses:
   **System Settings → Privacy & Security → Accessibility → Tinycast**.
   If typing fails with an "assistive access" error, also add `/usr/bin/osascript` to that list.
2. In Settings → Extensions → Human Typer, give **Type Clipboard** and **Stop Typing** keyboard shortcuts,
   and set the preferences described below.

## Install in Raycast (local development)

```bash
npm install
```

```bash
npm run dev
```

`npm run dev` imports the extension into Raycast. Then give Raycast Accessibility access
(**System Settings → Privacy & Security → Accessibility → Raycast**), and optionally assign hotkeys
in Raycast settings → Extensions.

## Preferences

| Preference | Default | Notes |
| --- | --- | --- |
| Typing Method | Native | *Native* sends every character as finished text: no Shift presses and no dead keys. *AppleScript* presses the real keys. See below. |
| Typing Speed | Fast (100 WPM) | Average speed, from 60 up to 300 WPM. Pauses and corrections are included. |
| Typos | Sometimes (2%) | Chance per letter. Only letters are mistyped. |
| Skip leading whitespace | off | Turn this on for editors that auto-indent (VS Code, JetBrains, Xcode). Otherwise indentation gets doubled. |
| Press Escape before each newline | off | Closes autocomplete popups so Return doesn't accept a suggestion. Don't use it in Vim. |
| Keep typing into the starting window | on | If you switch to another app while it types, the starting window is brought back before the next key press. |
| Background Typing (experimental) | off | Native method only. Types into the starting window while you use your Mac for other things. See below. |
| Start Delay | 1 s | Time to release the hotkey and focus the right window. |

## Tips for typing code into an IDE

IDEs "help" while you type, and that can garble typed code. For a clean result:

- **Auto-indent**: enable *Skip leading whitespace*.
- **Auto-closing brackets and quotes**: if extra `)`, `}` or `"` appear, turn auto-closing off.
  In VS Code, set `"editor.autoClosingBrackets": "never"` and `"editor.autoClosingQuotes": "never"`.
- **Autocomplete on Enter**: enable *Press Escape before each newline*,
  or set `"editor.acceptSuggestionOnEnter": "off"` in VS Code.
- A plain text editor, a terminal heredoc or a browser textarea will type the text verbatim.

## Typing methods

**Native (default).** A small Swift helper posts one key event per character, carrying the finished character
as text, with no modifier keys. This avoids two problems that real key presses cause:

- Windows **Sticky Keys** popping up over remote desktop. Windows turns it on when it sees Shift pressed five times,
  and `_`, capitals and other symbols each need Shift.
- **Dead keys** combining characters. On a Danish layout, `~ ^ ` ´ ¨` are dead keys, so pressing `~` and then `a`
  produces `ã`.

The helper is compiled on your Mac the first time you use it, which takes a few seconds, and then cached.
It needs the Xcode Command Line Tools:

```bash
xcode-select --install
```

Without them, the extension falls back to AppleScript and says so.

**AppleScript.** System Events `keystroke` presses the real keys for each character through your keyboard layout.
Apps that read physical key codes instead of text (games, remote desktop in *scancode* mode) need this method.

## Typing into a remote desktop

**Missing `{ } [ ] @ $ | \` characters.** In its default *scancode* mode, Windows App (Microsoft Remote Desktop)
sends physical keys, and the remote Windows applies its own layout to them. On a Danish Mac, `{` is
Option+Shift+8, which Windows reads as Alt+Shift+8, so nothing appears. Characters typed without Option work,
which is why `( )` come through. To fix it, switch the client to *Unicode* keyboard mode.
In Windows App, use the menu bar's **Connections → Keyboard Mode → Unicode**, or press **Control+Command+U**.
Unicode mode sends characters instead of keys.

**RStudio** both indents and closes brackets by itself:

- Turn on *Skip leading whitespace* in this extension's preferences.
- In RStudio, open **Tools → Global Options → Code → Editing** and untick *Insert matching parens/quotes*.
  Otherwise each auto-inserted `)` or `}` shows up as an extra character.

**"Clipboard has no text" after typing into a remote desktop.** Windows App shares the clipboard with the remote
session and can replace the Mac's clipboard with the remote one, sometimes with no plain text in it. Type Clipboard
retries briefly, then tries `pbpaste`. If there's still no text, it retypes the last text it typed, and the HUD
says so.

**Switching windows while it types.** macOS only delivers key presses to the frontmost window, and a remote desktop
client only forwards keys while it has focus, so nothing can type into a background window. With
*Keep typing into the starting window* on, the extension does the next best thing: if another app has focus when
the next key is due, it brings the starting app and window back first, then carries on. Run **Stop Typing** to
stop early.

**Using your Mac while it types (experimental).** Turn on *Background Typing*. The native helper then notes the app
that is in front when typing starts and sends every key event straight to that app's process
(`CGEventPostToPid`) instead of to whatever is frontmost. You can switch to other apps and type there yourself.
Whether this works depends on the app receiving the keys: some apps ignore keyboard input while they're in the
background. If nothing appears, turn the option off and use *Keep typing into the starting window* instead.
Keys go to the app's current window, so with several windows of the same app (for example two remote desktop
sessions), don't switch between them while it types.

## How it works

`src/lib/humanize.ts` turns the text into a list of keystrokes, backspaces and pauses. It's pure TypeScript and
covered by tests. Nothing is pasted, and the clipboard is only read, never changed. The list is played back in one
of two ways:

- **Native:** `src/lib/native-plan.ts` writes the list as a JSON plan for the Swift helper (`src/lib/native-source.ts`).
  The helper posts each character as a key event carrying that character as text (`CGEventKeyboardSetUnicodeString`),
  so any character works, emoji and `→` included. Return, Tab, Backspace and Escape are sent as key codes.
- **AppleScript:** `src/lib/applescript.ts` renders the list as one AppleScript that `osascript` runs through
  System Events. `keystroke` maps each character through your keyboard layout, so a character with no key on the
  layout (emoji, `→`) may come out wrong or be skipped.

```bash
npm test
```

`npm test` runs the type check and the unit tests.
