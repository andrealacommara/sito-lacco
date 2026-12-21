import UIKit
import UserNotifications
import Capacitor

class AppDelegate: NSObject, UIApplicationDelegate {
    /// Tocco su una notifica che ha avviato l'app da chiusa. iOS lo consegna con
    /// la scena, prima che il bridge Capacitor esista: lo si conserva e
    /// AppViewController lo passa al plugin push appena è caricato.
    static var pendingNotificationResponse: UNNotificationResponse?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        return true
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        if let response = options.notificationResponse {
            AppDelegate.pendingNotificationResponse = response
        }
        let configuration = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }

    // Push notifications: inoltra il token APNs (o l'errore) al plugin
    // @capacitor/push-notifications, che lo passa al codice web (src/lib/push.ts).
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }

    func application(
        _ application: UIApplication,
        supportedInterfaceOrientationsFor window: UIWindow?
    ) -> UIInterfaceOrientationMask {
        ApplicationDelegateProxy.shared.application(application, supportedInterfaceOrientationsFor: window)
    }
}
