import AppKit

// A dedicated synthetic application exercises the real AX selection notification.
let app = NSApplication.shared
app.setActivationPolicy(.regular)
let window = NSWindow(contentRect: NSRect(x: 200, y: 300, width: 460, height: 150),
                      styleMask: [.titled, .closable], backing: .buffered, defer: false)
window.title = "Second Memory selection fixture"
let text = NSTextView(frame: NSRect(x: 8, y: 8, width: 444, height: 134))
text.string = "lucid ephemeral"
text.font = NSFont.systemFont(ofSize: 24)
window.contentView?.addSubview(text)
window.makeKeyAndOrderFront(nil)
app.activate(ignoringOtherApps: true)
window.makeFirstResponder(text)

DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
    _ = Timer.scheduledTimer(withTimeInterval: 1.5, repeats: true) { _ in
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(text)
        text.setSelectedRange(NSRange(location: 0, length: 0))
        text.setSelectedRange(NSRange(location: 6, length: 9))
        NSAccessibility.post(element: text, notification: .selectedTextChanged)
    }
}
app.run()
