import { environment } from "@raycast/api";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { NATIVE_HELPER_SOURCE } from "./native-source";
import { runWithInputFile, type RunResult } from "./runner";

function run(file: string, args: string[], timeout = 0): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    execFile(file, args, { timeout, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) =>
      resolve({ ok: !error, output: `${stdout ?? ""}${stderr ?? ""}`.trim() || String(error?.message ?? "") }),
    );
  });
}

function helperDirectory(): string {
  return environment.supportPath || path.join(os.homedir(), "Library", "Application Support", "human-typer");
}

export class HelperUnavailableError extends Error {}

/**
 * Returns the path of the compiled helper, compiling it first if needed (a few seconds,
 * once per helper version). Throws HelperUnavailableError when it can't be built.
 */
export async function ensureNativeHelper(onCompile?: () => Promise<void> | void): Promise<string> {
  const hash = createHash("sha256").update(NATIVE_HELPER_SOURCE).digest("hex").slice(0, 12);
  const directory = helperDirectory();
  const binary = path.join(directory, `typer-${hash}`);
  try {
    await fs.access(binary);
    return binary;
  } catch {
    // Not built yet.
  }

  // Without the Command Line Tools, /usr/bin/xcrun would pop up an install dialog instead.
  const tools = await run("/usr/bin/xcode-select", ["-p"]);
  if (!tools.ok) {
    throw new HelperUnavailableError("Xcode Command Line Tools are not installed. Run: xcode-select --install");
  }

  await onCompile?.();
  await fs.mkdir(directory, { recursive: true });
  const source = path.join(directory, `typer-${hash}.swift`);
  await fs.writeFile(source, NATIVE_HELPER_SOURCE, "utf8");
  const temp = `${binary}.tmp`;
  const result = await run("/usr/bin/xcrun", ["swiftc", "-O", "-swift-version", "5", source, "-o", temp], 180_000);
  if (!result.ok) {
    throw new HelperUnavailableError(`Could not compile the native helper: ${result.output.slice(0, 300)}`);
  }
  await fs.rename(temp, binary);
  return binary;
}

export async function runNative(binary: string, plan: string): Promise<RunResult> {
  try {
    return await runWithInputFile(binary, plan, "json");
  } catch (error) {
    // Name the helper build, so a report shows whether an old helper ran.
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${message} [${path.basename(binary)}]`);
  }
}
