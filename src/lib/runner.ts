import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

/** Every script we run lives in a file whose name contains this marker, so Stop Typing can find it. */
export const SCRIPT_MARKER = "human-typer-run";

export interface RunResult {
  stopped: boolean;
}

export async function runAppleScript(source: string): Promise<RunResult> {
  const file = path.join(os.tmpdir(), `${SCRIPT_MARKER}-${process.pid}-${Date.now()}.applescript`);
  await fs.writeFile(file, source, "utf8");
  try {
    return await new Promise<RunResult>((resolve, reject) => {
      execFile("/usr/bin/osascript", [file], { maxBuffer: 1024 * 1024 }, (error, _stdout, stderr) => {
        if (!error) return resolve({ stopped: false });
        if (error.killed || error.signal) return resolve({ stopped: true });
        reject(new Error(stderr?.trim() || error.message));
      });
    });
  } finally {
    await fs.unlink(file).catch(() => undefined);
  }
}

export function stopRunningScripts(): Promise<boolean> {
  return new Promise((resolve) => {
    // pkill exits 1 when nothing matched.
    execFile("/usr/bin/pkill", ["-f", `osascript .*${SCRIPT_MARKER}`], (error) => resolve(!error));
  });
}
