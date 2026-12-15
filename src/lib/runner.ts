import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Every run's input file has this marker in its name and is passed as an argument, so
 * Stop Typing can find the process (osascript or the native helper) with `pkill -f`.
 */
export const RUN_MARKER = "human-typer-run";

/**
 * Written by Stop Typing before it kills the run. Runtimes differ in how they report a killed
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

/** Writes `contents` to a temp file and runs `executable <file>` until it exits. */
export async function runWithInputFile(executable: string, contents: string, extension: string): Promise<RunResult> {
  const id = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
  const file = path.join(os.tmpdir(), `${RUN_MARKER}-${id}.${extension}`);
  await consumeStopFlag();
  await fs.writeFile(file, contents, "utf8");
  try {
    return await new Promise<RunResult>((resolve, reject) => {
      execFile(executable, [file], { maxBuffer: 1024 * 1024 }, (error, _stdout, stderr) => {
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

export function runAppleScript(source: string): Promise<RunResult> {
  return runWithInputFile("/usr/bin/osascript", source, "applescript");
}

/** Kills any running typing process. Resolves true if one was running. */
export async function stopRunningScripts(): Promise<boolean> {
  await fs.writeFile(STOP_FLAG, "", "utf8").catch(() => undefined);
  const killed = await new Promise<boolean>((resolve) => {
    // pkill exits 1 when nothing matched.
    execFile("/usr/bin/pkill", ["-f", `${RUN_MARKER}-[0-9]`], (error) => resolve(!error));
  });
  if (!killed) await consumeStopFlag();
  return killed;
}
