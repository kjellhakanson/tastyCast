import { closeMainWindow, getPreferenceValues, showHUD, showToast, Toast } from "@raycast/api";
import { toAppleScript } from "./lib/applescript";
import { readTextToType, rememberTypedText } from "./lib/clipboard";
import { estimateDurationMs, humanize } from "./lib/humanize";
import { runAppleScript, stopRunningScripts } from "./lib/runner";

interface Preferences {
  speed: string;
  typoRate: string;
  stripIndentation: boolean;
  escapeBeforeNewline: boolean;
  startDelay: string;
  keepFocus: boolean;
}

function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

export default async function Command() {
  const prefs = getPreferenceValues<Preferences>();
  const input = await readTextToType();

  if (!input) {
    await showHUD("Clipboard has no text to type");
    return;
  }
  const { text, source } = input;
  await rememberTypedText(text);

  const startDelayMs = Math.max(0, (parseFloat(prefs.startDelay) || 0) * 1000);
  const actions = humanize(text, {
    wpm: Number(prefs.speed) || 100,
    typoRate: Number(prefs.typoRate) || 0,
    stripIndentation: prefs.stripIndentation,
    escapeBeforeNewline: prefs.escapeBeforeNewline,
  });

  // Only one typing session at a time.
  await stopRunningScripts();
  await closeMainWindow({ clearRootSearch: true });
  await showHUD(
    `⌨️ ${source === "last" ? "Clipboard has no text, retyping last text: " : "Typing "}${Array.from(text).length} characters (~${formatDuration(startDelayMs + estimateDurationMs(actions))})`,
  );

  try {
    const { stopped } = await runAppleScript(toAppleScript(actions, { startDelayMs, keepFocus: prefs.keepFocus }));
    await showHUD(stopped ? "⏹ Typing stopped" : "✅ Done typing");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const noPermission = /not allowed|1002|-1719|-25211|assistive/i.test(message);
    await showToast({
      style: Toast.Style.Failure,
      title: noPermission ? "Accessibility permission needed" : "Typing failed",
      message: noPermission
        ? "System Settings → Privacy & Security → Accessibility → enable Tinycast (or Raycast)"
        : message.slice(0, 200),
    });
  }
}
