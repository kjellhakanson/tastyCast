import { Clipboard, LocalStorage } from "@raycast/api";
import { execFile } from "node:child_process";

const LAST_TEXT_KEY = "lastTypedText";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function pbpaste(): Promise<string> {
  return new Promise((resolve) => {
    execFile("/usr/bin/pbpaste", [], { maxBuffer: 16 * 1024 * 1024 }, (error, stdout) =>
      resolve(error ? "" : String(stdout ?? "")),
    );
  });
}

export type TextSource = "clipboard" | "last";

/**
 * Reads the text to type. Remote desktop clients (Windows App and others) sync the clipboard with
 * the remote session and may hand macOS its contents late, or with no plain-text entry at all.
 * So: retry the clipboard briefly, try `pbpaste` as well, and finally fall back to the text that
 * was typed last time.
 */
export async function readTextToType(): Promise<{ text: string; source: TextSource } | undefined> {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await sleep(150);
    const text = (await Clipboard.readText().catch(() => undefined)) || (await pbpaste());
    if (text) return { text, source: "clipboard" };
  }
  const last = await LocalStorage.getItem<string>(LAST_TEXT_KEY);
  return last ? { text: last, source: "last" } : undefined;
}

export async function rememberTypedText(text: string): Promise<void> {
  await LocalStorage.setItem(LAST_TEXT_KEY, text);
}
