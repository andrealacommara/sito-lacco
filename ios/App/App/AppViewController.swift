import UIKit
import UserNotifications
import Capacitor

// Bridge view controller dell'app: registra i plugin nativi locali (non su npm).
class AppViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(NativeTabBarPlugin())
        bridge?.registerPluginInstance(NativeSettingsPlugin())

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
