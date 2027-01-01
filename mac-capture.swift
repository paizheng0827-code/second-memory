import AppKit
import ApplicationServices
import CoreGraphics
import CoreText
import Darwin
import Foundation
import ImageIO
import Vision

private struct OCRWord: Codable {
    let text: String
    let line: Int
    let x, y, width, height: Double
}

private struct OCRResult: Codable {
    let width: Int
    let height: Int
    let words: [OCRWord]
}

private enum CaptureFailure: Error { case image, test }

// Vision coordinates have their origin at the bottom left. The lookup window
// expects image-pixel coordinates with the origin at the top left.
private func recognize(_ image: CGImage) throws -> OCRResult {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["en-US"]
    request.usesLanguageCorrection = false
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])

    let observations = (request.results ?? []).sorted {
        if $0.boundingBox.midY != $1.boundingBox.midY {
            return $0.boundingBox.midY > $1.boundingBox.midY
        }
        return $0.boundingBox.minX < $1.boundingBox.minX
    }
    let pattern = try NSRegularExpression(pattern: "\\S+")
    let width = Double(image.width), height = Double(image.height)
    var words: [OCRWord] = []
    for (line, observation) in observations.enumerated() {
        guard let candidate = observation.topCandidates(1).first else { continue }
        let text = candidate.string
        let range = NSRange(text.startIndex..<text.endIndex, in: text)
        guard range.length > 0 else { continue }
        for match in pattern.matches(in: text, range: range) {
            guard let wordRange = Range(match.range, in: text) else { continue }
            let lineRect = observation.boundingBox
            let fallback = CGRect(x: lineRect.minX + lineRect.width * CGFloat(match.range.location) / CGFloat(range.length),
                                  y: lineRect.minY,
                                  width: lineRect.width * CGFloat(match.range.length) / CGFloat(range.length),
                                  height: lineRect.height)
            let box = try? candidate.boundingBox(for: wordRange)
            let rect = (box?.boundingBox ?? fallback).intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
            guard !rect.isNull, rect.width > 0, rect.height > 0 else { continue }
            words.append(OCRWord(text: String(text[wordRange]), line: line,
                                 x: Double(rect.minX) * width, y: Double(1 - rect.maxY) * height,
                                 width: Double(rect.width) * width, height: Double(rect.height) * height))
        }
    }
    return OCRResult(width: image.width, height: image.height, words: words)
}

private func normalizeSelection(_ raw: String) -> String? {
    guard raw.utf16.count <= 120 else { return nil }
    let text = raw.replacingOccurrences(of: "[’‘]", with: "'", options: .regularExpression)
        .replacingOccurrences(of: "[‐‑]", with: "-", options: .regularExpression)
        .replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
        .replacingOccurrences(of: "^[^a-zA-Z]+|[^a-zA-Z]+$", with: "", options: .regularExpression)
    guard text.range(of: "^[a-zA-Z]+(?:[-'][a-zA-Z]+)*(?: [a-zA-Z]+(?:[-'][a-zA-Z]+)*)*$", options: .regularExpression) != nil else { return nil }
    return text
}

private func attribute(_ element: AXUIElement, _ name: String) -> CFTypeRef? {
    var value: CFTypeRef?
    return AXUIElementCopyAttributeValue(element, name as CFString, &value) == .success ? value : nil
}

private func elementValue(_ value: CFTypeRef?) -> AXUIElement? {
    guard let value = value, CFGetTypeID(value) == AXUIElementGetTypeID() else { return nil }
    return unsafeBitCast(value, to: AXUIElement.self)
}

private func elementPID(_ element: AXUIElement) -> pid_t? {
    var pid: pid_t = 0
    return AXUIElementGetPid(element, &pid) == .success ? pid : nil
}

private func isSecure(_ element: AXUIElement, pid: pid_t) -> Bool {
    var current: AXUIElement? = element
    for _ in 0..<12 {
        guard let item = current, elementPID(item) == pid else { break }
        if attribute(item, kAXSubroleAttribute) as? String == kAXSecureTextFieldSubrole ||
            attribute(item, kAXRoleAttribute) as? String == kAXSecureTextFieldSubrole ||
            attribute(item, "AXProtectedContent") as? Bool == true {
            return true
        }
        current = elementValue(attribute(item, kAXParentAttribute))
    }
    return false
}

private func selectedPosition(_ element: AXUIElement, fallback: CGPoint) -> CGPoint {
    guard let range = attribute(element, kAXSelectedTextRangeAttribute), CFGetTypeID(range) == AXValueGetTypeID() else { return fallback }
    var bounds: CFTypeRef?
    guard AXUIElementCopyParameterizedAttributeValue(element, kAXBoundsForRangeParameterizedAttribute as CFString, range, &bounds) == .success,
          let value = bounds, CFGetTypeID(value) == AXValueGetTypeID() else { return fallback }
    var rect = CGRect.zero
    let axValue = unsafeBitCast(value, to: AXValue.self)
    guard AXValueGetValue(axValue, .cgRect, &rect), !rect.isEmpty, !rect.isNull,
          rect.minX.isFinite, rect.maxY.isFinite else { return fallback }
    return CGPoint(x: rect.minX, y: rect.maxY)
}

private func cursorPoint() -> CGPoint {
    CGEvent(source: nil)?.location ?? .zero
}

private func emit(_ message: String) {
    print(message)
    fflush(stdout)
}

// AX notifications are used for keyboard selections. A mouse-up listener
// covers applications that expose selected text but omit AX notifications.
// No key strokes, clipboard contents, entire fields or password fields are read.
private final class SelectionMonitor {
    let ownerPID: pid_t
    private var observer: AXObserver?
    private var observedFocus: AXUIElement?
    private var observedPID: pid_t?
    private var mouseMonitor: Any?
    private var pending: DispatchWorkItem?
    private var mouseDown: CGPoint?
    private var lastMouseUp: CGPoint?
    private var lastMouseUpAt: TimeInterval = 0
    private var lastText = ""
    private var lastTextAt: TimeInterval = 0
    private var permissionState: Bool?

    init(ownerPID: pid_t) { self.ownerPID = ownerPID }

    private func frontmostPID() -> pid_t? {
        guard let application = NSWorkspace.shared.frontmostApplication,
              application.processIdentifier != ownerPID,
              application.processIdentifier != getpid(),
              application.bundleIdentifier != "com.secondmemory.desktop" else { return nil }
        return application.processIdentifier
    }

    private func detachObserver() {
        if let observer = observer {
            CFRunLoopRemoveSource(CFRunLoopGetMain(), AXObserverGetRunLoopSource(observer), .commonModes)
        }
        observer = nil
        observedPID = nil
        observedFocus = nil
    }

    private func refreshObserver() {
        guard let pid = frontmostPID() else { detachObserver(); return }
        let application = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(application, 0.35)
        let focus = elementValue(attribute(application, kAXFocusedUIElementAttribute))
        if observedPID == pid {
            if let current = focus, let previous = observedFocus, CFEqual(current, previous) { return }
            if focus == nil && observedFocus == nil { return }
        }
        detachObserver()
        var created: AXObserver?
        let callback: AXObserverCallback = { _, element, name, refcon in
            guard let refcon = refcon else { return }
            let monitor = Unmanaged<SelectionMonitor>.fromOpaque(refcon).takeUnretainedValue()
            monitor.accessibilityEvent(element, name: name as String)
        }
        guard AXObserverCreate(pid, callback, &created) == .success, let next = created else { return }
        observer = next
        observedFocus = focus
        observedPID = pid
        let context = Unmanaged.passUnretained(self).toOpaque()
        _ = AXObserverAddNotification(next, application, kAXFocusedUIElementChangedNotification as CFString, context)
        _ = AXObserverAddNotification(next, application, kAXSelectedTextChangedNotification as CFString, context)
        if let focus = focus {
            _ = AXObserverAddNotification(next, focus, kAXSelectedTextChangedNotification as CFString, context)
        }
        CFRunLoopAddSource(CFRunLoopGetMain(), AXObserverGetRunLoopSource(next), .commonModes)
    }

    private func accessibilityEvent(_ element: AXUIElement, name: String) {
        if name == kAXFocusedUIElementChangedNotification {
            pending?.cancel()
            DispatchQueue.main.async { [weak self] in self?.refreshObserver() }
            return
        }
        guard name == kAXSelectedTextChangedNotification, mouseDown == nil,
              let pid = frontmostPID(), elementPID(element) == pid else { return }
        scheduleRead(pid: pid, from: element, point: cursorPoint(), fromMouse: false)
    }

    private func mouseEvent(_ event: NSEvent) {
        let point = event.cgEvent?.location ?? cursorPoint()
        if event.type == .leftMouseDown {
            mouseDown = point
            pending?.cancel()
            return
        }
        let start = mouseDown
        mouseDown = nil
        let dragged = start.map { abs($0.x - point.x) >= 4 || abs($0.y - point.y) >= 4 } ?? false
        let now = ProcessInfo.processInfo.systemUptime
        let doubleClick = event.clickCount >= 2 || (lastMouseUp.map {
            now - lastMouseUpAt <= NSEvent.doubleClickInterval && abs($0.x - point.x) <= 8 && abs($0.y - point.y) <= 8
        } ?? false)
        lastMouseUp = point
        lastMouseUpAt = now
        guard dragged || doubleClick, let pid = frontmostPID() else { return }
        scheduleRead(pid: pid, from: nil, point: point, fromMouse: true)
    }

    private func scheduleRead(pid: pid_t, from element: AXUIElement?, point: CGPoint, fromMouse: Bool) {
        pending?.cancel()
        let task = DispatchWorkItem { [weak self] in
            self?.readSelection(pid: pid, source: element, point: point, fromMouse: fromMouse)
        }
        pending = task
        DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(fromMouse ? 350 : 450), execute: task)
    }

    private func selection(in element: AXUIElement, pid: pid_t, point: CGPoint) -> (String, CGPoint)? {
        var current: AXUIElement? = element
        for _ in 0..<8 {
            guard let item = current, elementPID(item) == pid, !isSecure(item, pid: pid) else { return nil }
            if let raw = attribute(item, kAXSelectedTextAttribute) as? String, !raw.isEmpty {
                guard let text = normalizeSelection(raw) else { return nil }
                return (text, selectedPosition(item, fallback: point))
            }
            current = elementValue(attribute(item, kAXParentAttribute))
        }
        return nil
    }

    private func readSelection(pid: pid_t, source: AXUIElement?, point: CGPoint, fromMouse: Bool) {
        guard AXIsProcessTrusted(), frontmostPID() == pid, mouseDown == nil else { return }
        let application = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(application, 0.35)
        let focus = elementValue(attribute(application, kAXFocusedUIElementAttribute))
        if let focus = focus, isSecure(focus, pid: pid) { return }
        var candidates: [AXUIElement] = []
        if let source = source { candidates.append(source) }
        if fromMouse {
            let system = AXUIElementCreateSystemWide()
            AXUIElementSetMessagingTimeout(system, 0.35)
            var hit: AXUIElement?
            if AXUIElementCopyElementAtPosition(system, Float(point.x), Float(point.y), &hit) == .success,
               let hit = hit, elementPID(hit) == pid {
                if isSecure(hit, pid: pid) { return }
                candidates.append(hit)
            }
        }
        if let focus = focus { candidates.append(focus) }
        for element in candidates {
            guard let (text, position) = selection(in: element, pid: pid, point: point) else { continue }
            guard frontmostPID() == pid, position.x.isFinite, position.y.isFinite,
                  abs(position.x) < 1000000, abs(position.y) < 1000000 else { return }
            let now = ProcessInfo.processInfo.systemUptime
            if text == lastText && now - lastTextAt < 2 { return }
            lastText = text
            lastTextAt = now
            let encoded = Data(text.utf8).base64EncodedString()
            emit("TEXT|\(Int(position.x.rounded()))|\(Int(position.y.rounded()))|\(encoded)")
            return
        }
    }

    private func tick() {
        if Darwin.kill(ownerPID, 0) != 0 && errno == ESRCH { exit(0) }
        let trusted = AXIsProcessTrusted()
        if trusted != permissionState {
            permissionState = trusted
            if trusted {
                mouseMonitor = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .leftMouseUp]) { [weak self] event in
                    self?.mouseEvent(event)
                }
                emit("READY")
            } else {
                if let monitor = mouseMonitor { NSEvent.removeMonitor(monitor); mouseMonitor = nil }
                pending?.cancel()
                mouseDown = nil
                detachObserver()
                emit("PERMISSION")
            }
        }
        if trusted { refreshObserver() }
    }

    func run(prompt: Bool) {
        let application = NSApplication.shared
        application.setActivationPolicy(.prohibited)
        if prompt && !AXIsProcessTrusted() {
            let options = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
            _ = AXIsProcessTrustedWithOptions(options)
        }
        tick()
        _ = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.tick() }
        application.run()
    }
}

// Native smoke test uses a synthetic image. No screen or accessibility data is needed.
private func selfTest() throws {
    guard normalizeSelection("  (ephemeral) ") == "ephemeral",
          normalizeSelection("lucid\nthought") == "lucid thought",
          normalizeSelection("123") == nil, normalizeSelection("abc 123 xyz") == nil,
          normalizeSelection(String(repeating: "a", count: 121)) == nil else { throw CaptureFailure.test }
    guard let context = CGContext(data: nil, width: 1000, height: 180, bitsPerComponent: 8, bytesPerRow: 0,
                                  space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { throw CaptureFailure.test }
    context.setFillColor(CGColor(gray: 1, alpha: 1))
    context.fill(CGRect(x: 0, y: 0, width: 1000, height: 180))
    let attributes: [NSAttributedString.Key: Any] = [NSAttributedString.Key(kCTFontAttributeName as String): CTFontCreateWithName("Helvetica" as CFString, 44, nil),
                                                     NSAttributedString.Key(kCTForegroundColorAttributeName as String): CGColor(gray: 0, alpha: 1)]
    for (index, text) in ["lucid ephemeral", "mitigate abundant"].enumerated() {
        context.textPosition = CGPoint(x: 24, y: CGFloat(115 - index * 65))
        let line = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: attributes) as CFAttributedString)
        CTLineDraw(line, context)
    }
    guard let image = context.makeImage() else { throw CaptureFailure.test }
    let result = try recognize(image)
    guard result.words.map({ $0.text.lowercased() }) == ["lucid", "ephemeral", "mitigate", "abundant"],
          result.words[0].y < result.words[2].y,
          result.words[0].x < result.words[1].x,
          result.words.allSatisfy({ $0.x >= 0 && $0.y >= 0 && $0.width > 0 && $0.height > 0 && $0.x+$0.width <= 1000.01 && $0.y+$0.height <= 180.01 }) else {
        FileHandle.standardError.write(Data("Synthetic OCR test returned: \(result.words.map(\.text))\n".utf8))
        throw CaptureFailure.test
    }
    emit("MAC_CAPTURE_SELF_TEST_OK")
}

let args = CommandLine.arguments
do {
    if args.count == 2 && args[1] == "--self-test" {
        try selfTest()
    } else if args.count == 3 && args[1] == "ocr" {
        guard let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: args[2]) as CFURL, nil),
              let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { throw CaptureFailure.image }
        let data = try JSONEncoder().encode(recognize(image))
        FileHandle.standardOutput.write(data)
    } else if (args.count == 3 || args.count == 4) && args[1] == "selection", let pid = pid_t(args[2]), pid > 0 {
        let monitor = SelectionMonitor(ownerPID: pid)
        monitor.run(prompt: args.count == 4 && args[3] == "--prompt")
    } else {
        exit(2)
    }
} catch {
    // Errors do not include recognized text or image contents.
    FileHandle.standardError.write(Data("MAC_CAPTURE_FAILED\n".utf8))
    exit(1)
}
