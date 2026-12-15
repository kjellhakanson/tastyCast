import { showHUD } from "@raycast/api";
import { stopRunningScripts } from "./lib/runner";

export default async function Command() {
  const stopped = await stopRunningScripts();
  await showHUD(stopped ? "⏹ Stopped typing" : "Nothing is being typed");
}
