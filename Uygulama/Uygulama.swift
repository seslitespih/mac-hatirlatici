import UIKit
import WebKit
import AVFoundation

@main
final class Uygulama: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // oyun hem ses çıkarır hem büyü sözlerini dinler; ses kulaklıktan değil hoparlörden gelsin
        try? AVAudioSession.sharedInstance().setCategory(.playAndRecord, mode: .default, options: [.mixWithOthers, .defaultToSpeaker, .allowBluetoothA2DP])
        application.isIdleTimerDisabled = true // oyuna dokunulmadan oynanır: ekran kararmasın, tuş kilidi girmesin
        return true
    }
    func application(_ application: UIApplication, configurationForConnecting s: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: nil, sessionRole: s.role)
        c.delegateClass = Sahne.self
        return c
    }
}

final class Sahne: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let ws = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: ws)
        w.rootViewController = OyunEkrani()
        w.makeKeyAndVisible()
        window = w
    }
}

/// Oyunun dosyalarını uygulamanın içinden verir (internet gerekmez).
final class DosyaVerici: NSObject, WKURLSchemeHandler {
    static let sema = "oyun"
    private let tur = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "mjs": "text/javascript; charset=utf-8",
                       "wasm": "application/wasm", "tflite": "application/octet-stream", "json": "application/json", "jpg": "image/jpeg", "png": "image/png",
                       "webp": "image/webp", "woff2": "font/woff2", "bin": "application/octet-stream", "task": "application/octet-stream"]
    func webView(_ webView: WKWebView, start gorev: WKURLSchemeTask) {
        guard let u = gorev.request.url, let kok = Bundle.main.resourceURL?.appendingPathComponent("Web").standardizedFileURL else { return }
        let yol = u.path.isEmpty || u.path == "/" ? "index.html" : String(u.path.dropFirst())
        let dosya = kok.appendingPathComponent(yol).standardizedFileURL
        let icerde = dosya.path.hasPrefix(kok.path + "/")
        let veri = icerde ? try? Data(contentsOf: dosya, options: .mappedIfSafe) : nil
        let bas = ["Content-Type": tur[dosya.pathExtension.lowercased()] ?? "application/octet-stream",
                   "Content-Length": String(veri?.count ?? 0), "Access-Control-Allow-Origin": "*", "Cache-Control": "no-cache"]
        gorev.didReceive(HTTPURLResponse(url: u, statusCode: veri == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: bas)!)
        gorev.didReceive(veri ?? Data())
        gorev.didFinish()
    }
    func webView(_ webView: WKWebView, stop gorev: WKURLSchemeTask) {}
}

final class OyunEkrani: UIViewController, WKUIDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    private var web: WKWebView!
    private let hafif = UIImpactFeedbackGenerator(style: .light)
    private let orta = UIImpactFeedbackGenerator(style: .medium)
    private let agir = UIImpactFeedbackGenerator(style: .heavy)
    private let kayitAdi = "oyun-kayitlari"

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .bottom }

    override func viewDidLoad() {
        super.viewDidLoad()
        let zemin = UIColor(red: 28 / 255, green: 15 / 255, blue: 66 / 255, alpha: 1) // açılış resminin moru
        view.backgroundColor = zemin
        let a = WKWebViewConfiguration()
        a.setURLSchemeHandler(DosyaVerici(), forURLScheme: DosyaVerici.sema)
        a.allowsInlineMediaPlayback = true
        a.mediaTypesRequiringUserActionForPlayback = []
        a.userContentController.add(Zayif(self), name: "kayit")
        a.userContentController.add(Zayif(self), name: "titret")
        a.userContentController.add(Zayif(self), name: "bilgi")
        a.userContentController.addUserScript(WKUserScript(source: baslangic(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: view.bounds, configuration: a)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.uiDelegate = self
        web.navigationDelegate = self
        web.isOpaque = false
        web.backgroundColor = zemin
        web.scrollView.backgroundColor = zemin
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.allowsLinkPreview = false
        #if DEBUG
        web.isInspectable = true
        #endif
        view.addSubview(web)
        ac()
    }

    private func ac() {
        var yol = "index.html"
        #if DEBUG
        // yalnız deneme derlemesinde: hangi sayfanın açılacağı dışarıdan söylenebilir
        if let s = ProcessInfo.processInfo.environment["SAYFA"] { yol = s }
        #endif
        web.load(URLRequest(url: URL(string: "\(DosyaVerici.sema)://uygulama/\(yol)")!))
    }

    /// Kayıtlar telefonun kendi hafızasında da tutulur; web tarafı silinirse buradan geri konur.
    private func baslangic() -> String {
        let k = UserDefaults.standard.dictionary(forKey: kayitAdi) as? [String: String] ?? [:]
        let j = (try? JSONSerialization.data(withJSONObject: k)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        return """
        (()=>{const k=\(j);for(const a in k)try{if(!localStorage.getItem(a))localStorage.setItem(a,k[a])}catch{}
        const b=m=>{try{webkit.messageHandlers.bilgi.postMessage(String(m))}catch{}};
        addEventListener('error',e=>b('HATA '+(e.message||e.target?.src||e.type)),true);addEventListener('unhandledrejection',e=>b('HATA '+e.reason))})();
        """
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        switch m.name {
        case "kayit":
            guard let d = m.body as? [String], d.count == 2 else { return }
            var k = UserDefaults.standard.dictionary(forKey: kayitAdi) as? [String: String] ?? [:]
            k[d[0]] = d[1]
            UserDefaults.standard.set(k, forKey: kayitAdi)
        case "titret":
            guard let d = m.body as? [Double] else { return }
            var t = 0.0
            for (i, ms) in d.prefix(9).enumerated() { // sırayla: titre, bekle, titre…
                if i % 2 == 0 {
                    let g = ms < 22 ? hafif : ms < 45 ? orta : agir
                    let guc = CGFloat(min(1, max(0.45, ms / 60)))
                    DispatchQueue.main.asyncAfter(deadline: .now() + t) { g.impactOccurred(intensity: guc); g.prepare() }
                }
                t += ms / 1000
            }
        case "bilgi":
            NSLog("BS_BILGI %@", String(describing: m.body))
        default: break
        }
    }

    // kamera ve mikrofon iznini yalnız iOS sorar, sayfa ikinci kez sormaz
    @available(iOS 15.0, *)
    func webView(_ w: WKWebView, requestMediaCapturePermissionFor o: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo,
                 type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(o.protocol == DosyaVerici.sema ? .grant : .deny)
    }

    // oyunun dışına çıkan hiçbir bağlantı açılmaz
    func webView(_ w: WKWebView, decidePolicyFor n: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(["oyun", "blob", "about"].contains(n.request.url?.scheme ?? "") ? .allow : .cancel)
    }

    #if DEBUG
    // yalnız deneme derlemesinde: sayfa açılınca verilen denemeyi çalıştırır
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
        if let k = ProcessInfo.processInfo.environment["KOD"] { w.evaluateJavaScript(k) { _, _ in } }
    }
    #endif

    // telefon belleği daralıp sayfayı kapatırsa oyun kendiliğinden yeniden açılır
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }
}

final class Zayif: NSObject, WKScriptMessageHandler {
    weak var h: WKScriptMessageHandler?
    init(_ h: WKScriptMessageHandler) { self.h = h }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { h?.userContentController(c, didReceive: m) }
}
