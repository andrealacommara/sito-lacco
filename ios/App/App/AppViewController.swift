import UIKit
import UserNotifications
import Capacitor

// Bridge view controller dell'app: registra i plugin nativi locali (non su npm).
class AppViewController: CAPBridgeViewController {
    private var splash: LaunchSplashView?

    override func viewDidLoad() {
        super.viewDidLoad()
        // Splash animata sopra il sito finché il codice web non chiama NativeSplash.hide.
        let splash = LaunchSplashView(frame: view.bounds)
        splash.onFinish = { [weak self] in self?.splash = nil }
        view.addSubview(splash)
        self.splash = splash
    }

    /// La tab bar e gli altri overlay nativi restano sotto la splash finché c'è.
    func keepSplashOnTop() {
        if let splash { view.bringSubviewToFront(splash) }
    }

    func hideSplash() {
        splash?.hide()
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(NativeTabBarPlugin())
        bridge?.registerPluginInstance(NativeSettingsPlugin())
        bridge?.registerPluginInstance(NativeSplashPlugin())
        bridge?.registerPluginInstance(NativePhotosPlugin())
        bridge?.registerPluginInstance(NativeSharePlugin())

        // Swipe dal bordo sinistro per tornare alla pagina precedente, come nelle
        // app iOS: funziona anche con la cronologia di React Router (pushState).
        webView?.allowsBackForwardNavigationGestures = true

        // App avviata dal tocco su una notifica: il plugin push lo trattiene
        // finché il codice web non aggiunge il listener (src/lib/push.ts).
        if let response = AppDelegate.pendingNotificationResponse, let bridge = bridge {
            AppDelegate.pendingNotificationResponse = nil
            bridge.notificationRouter.userNotificationCenter(
                UNUserNotificationCenter.current(),
                didReceive: response,
                withCompletionHandler: {}
            )
        }
    }
}
