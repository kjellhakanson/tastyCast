import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

/** Every script we run lives in a file whose name contains this marker, so Stop Typing can find it. */
export const SCRIPT_MARKER = "human-typer-run";

/**
 * Written by Stop Typing before it kills the script. Runtimes differ in how they report a killed
 * child (Raycast's Node sets `error.signal`, Tinycast's runtime doesn't), so this flag is how a
 * run tells "stopped on purpose" apart from a real failure, in either app.
 */
const STOP_FLAG = path.join(os.tmpdir(), "human-typer-stop-requested");

export interface RunResult {
  stopped: boolean;
}

async function consumeStopFlag(): Promise<boolean> {
  try {
    await fs.unlink(STOP_FLAG);
    return true;
  } catch {
    return false;
  }
}

export async function runAppleScript(source: string): Promise<RunResult> {
  const id = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
  const file = path.join(os.tmpdir(), `${SCRIPT_MARKER}-${id}.applescript`);
  await consumeStopFlag();
  await fs.writeFile(file, source, "utf8");
  try {
    return await new Promise<RunResult>((resolve, reject) => {
      execFile("/usr/bin/osascript", [file], { maxBuffer: 1024 * 1024 }, (error, _stdout, stderr) => {
        if (!error) return resolve({ stopped: false });
        consumeStopFlag().then((requested) => {
          if (requested || error.killed || error.signal) resolve({ stopped: true });
          else reject(new Error(String(stderr ?? "").trim() || error.message));
        });
      });
    });
  } finally {
    await fs.unlink(file).catch(() => undefined);
  }
}

/** Kills any running typing script. Resolves true if one was running. */
export async function stopRunningScripts(): Promise<boolean> {
  await fs.writeFile(STOP_FLAG, "", "utf8").catch(() => undefined);
  const killed = await new Promise<boolean>((resolve) => {
    // pkill exits 1 when nothing matched.
    execFile("/usr/bin/pkill", ["-f", `osascript .*${SCRIPT_MARKER}`], (error) => resolve(!error));
  });
  if (!killed) await consumeStopFlag();
  return killed;
}
