/**
 * Swift source of the native typing helper. It is compiled on the user's Mac on first use
 * (see native.ts) and cached by a hash of this source, so editing it triggers a rebuild.
 *
 * Why native: AppleScript's `keystroke` presses the real keys for a character, Shift and
 * dead keys included. Over remote desktop that trips Windows Sticky Keys (five Shift presses)
 * and dead keys turn "~a" into "ã". The helper instead posts one key event per character
 * that carries the finished character as its Unicode string, with no modifier flags.
 *
 * Usage: helper <plan.json>
 *   plan = { startDelayMs, keepFocus, background?, targetBundleId?, actions: [{ t: "c", c } | { t: "k", k } | { t: "p", ms }] }
 *   "c" types a character, "k" presses a virtual key code, "p" pauses.
 *   background: post every event straight to the app that was frontmost at the start
 *   (CGEventPostToPid), so the user can keep working elsewhere. Whether an app accepts
 *   key events while in the background is up to the app.
 *   targetBundleId: the app the launcher reported as frontmost, a fallback for finding the target.
 */
export const NATIVE_HELPER_SOURCE = String.raw`
import Cocoa
import ApplicationServices

struct Action: Decodable {
    let t: String
    let c: String?
    let k: Int?
    let ms: Double?
}

struct Plan: Decodable {
    let startDelayMs: Double
    let keepFocus: Bool
    let background: Bool?
    let targetBundleId: String?
    let actions: [Action]
}

func fail(_ message: String, _ code: Int32) -> Never {
    FileHandle.standardError.write((message + "\n").data(using: .utf8)!)
    exit(code)
}

guard CommandLine.arguments.count > 1 else { fail("usage: helper <plan.json>", 2) }
guard AXIsProcessTrusted() else {
    fail("not allowed to send keystrokes: Accessibility (assistive access) permission is missing", 3)
}
guard let data = FileManager.default.contents(atPath: CommandLine.arguments[1]),
      let plan = try? JSONDecoder().decode(Plan.self, from: data)
else { fail("could not read plan", 4) }

func sleepMs(_ ms: Double) {
    if ms > 0 { usleep(useconds_t(ms * 1000)) }
}

var targetPid: pid_t = 0
var targetWindow: AXUIElement?
let background = plan.background ?? false

func post(keyCode: CGKeyCode, text: String?) {
    for down in [true, false] {
        guard let event = CGEvent(keyboardEventSource: nil, virtualKey: keyCode, keyDown: down) else { continue }
        event.flags = []
        if let text = text {
            var units = Array(text.utf16)
            event.keyboardSetUnicodeString(stringLength: units.count, unicodeString: &units)
        }
        if background && targetPid != 0 {
            event.postToPid(targetPid)
        } else {
            event.post(tap: .cghidEventTap)
        }
        if down { usleep(3000) }
    }
}

func focusedPid() -> pid_t? {
    var value: CFTypeRef?
    guard AXUIElementCopyAttributeValue(
        AXUIElementCreateSystemWide(), kAXFocusedApplicationAttribute as CFString, &value) == .success,
        let element = value
    else { return nil }
    var pid: pid_t = 0
    guard AXUIElementGetPid(element as! AXUIElement, &pid) == .success else { return nil }
    return pid
}

// The app in front when typing starts. The Accessibility query can come back empty (seen with
// apps in a macOS full-screen space), so fall back to NSWorkspace, to the app the launcher
// reported, then to the owner of the frontmost normal window on screen.
var lookupLog: [String] = []

func frontmostPid() -> pid_t? {
    if let pid = focusedPid() { return pid }
    lookupLog.append("accessibility: none")

    // NSWorkspace updates its app list on the run loop, which a command-line tool never runs.
    RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.05))
    if let app = NSWorkspace.shared.frontmostApplication,
       app.processIdentifier != ProcessInfo.processInfo.processIdentifier
    {
        return app.processIdentifier
    }
    lookupLog.append("workspace: none")

    if let bundleId = plan.targetBundleId, !bundleId.isEmpty {
        if let app = NSRunningApplication.runningApplications(withBundleIdentifier: bundleId).first {
            return app.processIdentifier
        }
        lookupLog.append("launcher hint \(bundleId): not running")
    } else {
        lookupLog.append("launcher hint: none")
    }

    let options: CGWindowListOption = [.optionOnScreenOnly, .excludeDesktopElements]
    guard let windows = CGWindowListCopyWindowInfo(options, kCGNullWindowID) as? [[String: Any]] else {
        lookupLog.append("window list: unavailable")
        return nil
    }
    let own = ProcessInfo.processInfo.processIdentifier
    for window in windows {
        let layer = (window[kCGWindowLayer as String] as? NSNumber)?.intValue
        let owner = (window[kCGWindowOwnerPID as String] as? NSNumber)?.int32Value
        if layer == 0, let pid = owner, pid != own { return pid }
    }
    lookupLog.append("window list: \(windows.count) windows, none usable")
    return nil
}

func captureTarget() {
    guard let pid = frontmostPid() else { return }
    targetPid = pid
    var value: CFTypeRef?
    if AXUIElementCopyAttributeValue(
        AXUIElementCreateApplication(pid), kAXFocusedWindowAttribute as CFString, &value) == .success,
        let window = value
    {
        targetWindow = (window as! AXUIElement)
    }
}

// If another app took focus, bring the starting app and window back before the next key.
func ensureFocus() {
    guard targetPid != 0, let current = focusedPid(), current != targetPid else { return }
    AXUIElementSetAttributeValue(
        AXUIElementCreateApplication(targetPid), kAXFrontmostAttribute as CFString, kCFBooleanTrue)
    NSRunningApplication(processIdentifier: targetPid)?.activate(options: [])
    usleep(150_000)
    if let window = targetWindow {
        AXUIElementPerformAction(window, kAXRaiseAction as CFString)
        AXUIElementSetAttributeValue(window, kAXMainAttribute as CFString, kCFBooleanTrue)
    }
    usleep(150_000)
}

sleepMs(plan.startDelayMs)
if plan.keepFocus || background { captureTarget() }
if background && targetPid == 0 {
    fail("could not find the frontmost app to type into (\(lookupLog.joined(separator: "; "))). Click into the target window before typing starts", 5)
}
let refocus = plan.keepFocus && !background

for action in plan.actions {
    switch action.t {
    case "p":
        sleepMs(action.ms ?? 0)
    case "c":
        if refocus { ensureFocus() }
        post(keyCode: 0, text: action.c ?? "")
    case "k":
        if refocus { ensureFocus() }
        post(keyCode: CGKeyCode(action.k ?? 0), text: nil)
    default:
        break
    }
}
`;
