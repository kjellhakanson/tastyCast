import type { Action } from "./humanize";

const KEY_CODES = { return: 36, tab: 48, backspace: 51, escape: 53 } as const;

export type PlanAction = { t: "c"; c: string } | { t: "k"; k: number } | { t: "p"; ms: number };

export interface NativePlanOptions {
  startDelayMs: number;
  keepFocus: boolean;
  /** Post events straight to the starting app, so the user can work elsewhere meanwhile. */
  background?: boolean;
  /** Bundle id of the app the launcher reports as frontmost; the helper's last-resort target. */
  targetBundleId?: string;
}

/** Converts actions into the JSON plan the native helper reads. */
export function toNativePlan(actions: Action[], options: NativePlanOptions): string {
  const planActions: PlanAction[] = actions.map((a) => {
    switch (a.type) {
      case "pause":
        return { t: "p", ms: a.ms };
      case "char":
        return { t: "c", c: a.char };
      default:
        return { t: "k", k: KEY_CODES[a.type] };
    }
  });
  return JSON.stringify({
    startDelayMs: options.startDelayMs,
    keepFocus: options.keepFocus,
    background: options.background ?? false,
    targetBundleId: options.targetBundleId ?? "",
    actions: planActions,
  });
}
