import UIKit
import WebKit
import SQLite3
import AVFoundation
import GoogleSignIn
import UserNotifications

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = StudyController()
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey : Any] = [:]) -> Bool {
        GIDSignIn.sharedInstance.handle(url)
    }
}

final class Lexicon {
    enum Failure: Error { case database }
    private var database: OpaquePointer?
    init() {
        if let file = Bundle.main.path(forResource:"dictionary", ofType:"db", inDirectory:"Resources") {
            sqlite3_open_v2(file, &database, SQLITE_OPEN_READONLY, nil)
        }
    }
    deinit { sqlite3_close(database) }
    func rows(_ sql: String, _ args: [Any]) throws -> [[String:Any]] {
        guard let db = database, sql.hasPrefix("SELECT "), !sql.contains(";"), sql.count < 2500 else { throw Failure.database }
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK, let statement = stmt else { throw Failure.database }
        defer { sqlite3_finalize(statement) }
        guard sqlite3_stmt_readonly(statement) != 0, Int(sqlite3_bind_parameter_count(statement)) == args.count else { throw Failure.database }
        for (index,value) in args.enumerated() {
            let pos = Int32(index + 1)
            if let number = value as? NSNumber {
                sqlite3_bind_int64(statement,pos,number.int64Value)
            } else if let text = value as? String {
                sqlite3_bind_text(statement,pos,text,-1,unsafeBitCast(-1,to:sqlite3_destructor_type.self))
            } else { throw Failure.database }
        }
        var output = [[String:Any]]()
        while output.count < 4000 {
            let status = sqlite3_step(statement)
            if status == SQLITE_DONE { break }
            guard status == SQLITE_ROW else { throw Failure.database }
            var row = [String:Any]()
            for index in 0..<sqlite3_column_count(statement) {
                let field = String(cString:sqlite3_column_name(statement,index))
                if sqlite3_column_type(statement,index) == SQLITE_INTEGER { row[field] = sqlite3_column_int64(statement,index) }
                else if let text = sqlite3_column_text(statement,index) { row[field] = String(cString:text) }
            }
            output.append(row)
        }
        return output
    }
}

final class StudyController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate, AVSpeechSynthesizerDelegate {
    private var web: WKWebView!
    private var localPage: URL!
    private let queue = DispatchQueue(label:"com.secondmemory.dictionary")
    private let lexicon = Lexicon()
    private let voice = AVSpeechSynthesizer()
    private var speaking: [ObjectIdentifier:Int] = [:]
    private var googleID: String { Bundle.main.object(forInfoDictionaryKey:"GIDClientID") as? String ?? "" }
    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.userContentController.add(self,name:"SecondMemory")
        web = WKWebView(frame:view.bounds,configuration:config)
        web.autoresizingMask = [.flexibleWidth,.flexibleHeight]
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.navigationDelegate = self
        view.addSubview(web)
        voice.delegate = self
        let dir = Bundle.main.bundleURL.appendingPathComponent("Resources/www",isDirectory:true)
        localPage = dir.appendingPathComponent("index.html")
        web.loadFileURL(localPage, allowingReadAccessTo:dir)
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, url.isFileURL, url.standardizedFileURL.path == localPage.path else { decisionHandler(.cancel); return }
        decisionHandler(.allow)
    }
    private func respond(_ id: Int,_ value: Any = NSNull(),_ error: String = "") {
        web.callAsyncJavaScript("window.receiveNative(id,data,error)",arguments:["id":id,"data":value,"error":error],in:nil,in:.page,completionHandler:nil)
    }
    func userContentController(_ controller: WKUserContentController,didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.isFileURL == true,
              let raw = message.body as? String, let bytes = raw.data(using:.utf8),
              let obj = try? JSONSerialization.jsonObject(with:bytes) as? [String:Any],
              let id = obj["id"] as? Int, let action = obj["action"] as? String else { return }
        switch action {
        case "query":
            let sql = obj["sql"] as? String ?? ""
            let args = obj["args"] as? [Any] ?? []
            queue.async { [lexicon] in
                let rows = try? lexicon.rows(sql,args)
                DispatchQueue.main.async {
                    if let rows = rows { self.respond(id,rows) }
                    else { self.respond(id,NSNull(),"无法查询本机词典。") }
                }
            }
        case "status": respond(id,!googleID.isEmpty)
        case "login":
            guard !googleID.isEmpty else { respond(id,NSNull(),"尚未配置 Google 登录。"); return }
            GIDSignIn.sharedInstance.configuration = GIDConfiguration(clientID:googleID)
            GIDSignIn.sharedInstance.signIn(withPresenting:self) { result, _ in
                guard let user = result?.user, let sub = user.userID, let profile = user.profile else {
                    self.respond(id,NSNull(),"登录未完成。"); return
                }
                self.respond(id,["id":sub,"email":profile.email,"name":profile.name])
            }
        case "logout":
            GIDSignIn.sharedInstance.signOut()
            respond(id,true)
        case "speak":
            guard let text = obj["text"] as? String, text.count <= 160, let us = AVSpeechSynthesisVoice(language:"en-US") else {
                respond(id,NSNull(),"请安装美式英语语音。"); return
            }
            voice.stopSpeaking(at:.immediate)
            let utterance = AVSpeechUtterance(string:text)
            utterance.voice = us
            utterance.rate = 0.44
            speaking[ObjectIdentifier(utterance)] = id
            voice.speak(utterance)
        case "stop": voice.stopSpeaking(at:.immediate); respond(id,true)
        case "reminder":
            let parts = (obj["time"] as? String ?? "").split(separator:":").compactMap { Int($0) }
            guard parts.count == 2 else { respond(id,NSNull(),"时间无效"); return }
            let center = UNUserNotificationCenter.current()
            center.requestAuthorization(options:[.alert,.sound]) { granted,_ in
                guard granted else { DispatchQueue.main.async { self.respond(id,NSNull(),"通知未授权") }; return }
                let body = UNMutableNotificationContent()
                body.title = "Second Memory"
                body.body = "该回来背几个 SAT 单词了。"
                body.sound = .default
                let trigger = UNCalendarNotificationTrigger(dateMatching:DateComponents(hour:parts[0],minute:parts[1]),repeats:true)
                center.add(UNNotificationRequest(identifier:"study",content:body,trigger:trigger)) { err in
                    DispatchQueue.main.async { self.respond(id,true,err == nil ? "" : "无法设置通知。") }
                }
            }
        default: respond(id, NSNull(), "未知操作")
        }
    }
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,didFinish utterance: AVSpeechUtterance) { complete(utterance) }
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,didCancel utterance: AVSpeechUtterance) { complete(utterance) }
    private func complete(_ utterance: AVSpeechUtterance) {
        if let id = speaking.removeValue(forKey:ObjectIdentifier(utterance)) { respond(id,true) }
    }
}
