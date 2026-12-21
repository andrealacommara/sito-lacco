import UIKit
import Capacitor

// ====================== NATIVE SPLASH ====================== //
// Il codice web (src/lib/nativeApp.ts) chiama hide() quando il sito è pronto:
//   hide({ theme?, expiresAt? })
// theme/expiresAt sono la scelta manuale del tema nel sito (vale 24h): si salvano
// perché al prossimo avvio la splash abbia subito il tema giusto.
@objc(NativeSplashPlugin)
public class NativeSplashPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeSplashPlugin"
    public let jsName = "NativeSplash"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "hide", returnType: CAPPluginReturnPromise)
    ]

    @objc func hide(_ call: CAPPluginCall) {
        let defaults = UserDefaults.standard
        if let theme = call.getString("theme"), let expiresAt = call.getDouble("expiresAt") {
            defaults.set(theme, forKey: LaunchSplashView.themeKey)
            defaults.set(expiresAt, forKey: LaunchSplashView.themeExpiryKey)
        } else {
            defaults.removeObject(forKey: LaunchSplashView.themeKey)
            defaults.removeObject(forKey: LaunchSplashView.themeExpiryKey)
        }

        DispatchQueue.main.async {
            (self.bridge?.viewController as? AppViewController)?.hideSplash()
            call.resolve()
        }
    }
}
