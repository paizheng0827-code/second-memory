// CI smoke test. Use only a fresh profile, and never drive a user's running app.
import AppKit
import CoreGraphics
import Foundation

func testLaunch() throws {
    let app = URL(fileURLWithPath: CommandLine.arguments[1])
    let profile = CommandLine.arguments[2]
    try FileManager.default.createDirectory(atPath: profile, withIntermediateDirectories: false)
    let child = Process()
    child.executableURL = app.appendingPathComponent("Contents/MacOS/Second Memory")
    child.arguments = ["--user-data-dir=" + profile]
    try child.run()
    defer { if child.isRunning { child.terminate() } }
    let deadline = Date().addingTimeInterval(45)
    while child.isRunning && Date() < deadline {
        let items = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
        for item in items {
            guard item[kCGWindowOwnerPID as String] as? Int32 == child.processIdentifier,
                  item[kCGWindowLayer as String] as? Int == 0,
                  let bounds = item[kCGWindowBounds as String] as? [String: Any],
                  let width = bounds["Width"] as? Double, width >= 800,
                  let height = bounds["Height"] as? Double, height >= 500 else { continue }
            Thread.sleep(forTimeInterval: 3)
            if child.isRunning {
                print("MAC_APP_WINDOW_OK", Int(width), Int(height))
                return
            }
        }
        Thread.sleep(forTimeInterval: 0.5)
    }
    throw NSError(domain:"SecondMemory", code:1, userInfo:[NSLocalizedDescriptionKey: "App did not show its main window"])
}
try testLaunch()
