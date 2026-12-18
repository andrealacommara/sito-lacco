import UIKit
import Capacitor

// Bridge view controller dell'app: registra i plugin nativi locali (non su npm).
class AppViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(NativeTabBarPlugin())
        bridge?.registerPluginInstance(NativeSettingsPlugin())
    }
}
