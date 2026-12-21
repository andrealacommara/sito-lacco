import UIKit
import Capacitor
import LinkPresentation

// ====================== NATIVE SHARE ====================== //
// Il codice web (src/lib/share.ts) chiama share({ title, url }) dai tasti
// "Condividi" di release ed eventi: si apre il pannello di condivisione di iOS
// (AirDrop, Messaggi, storie Instagram…) con il link https://www.lacco.it/...
@objc(NativeSharePlugin)
public class NativeSharePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeSharePlugin"
    public let jsName = "NativeShare"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise)
    ]

    @objc func share(_ call: CAPPluginCall) {
        guard let raw = call.getString("url"), let url = URL(string: raw),
              url.scheme == "https" else {
            call.reject("URL non valido", "invalid_url")
            return
        }
        let title = call.getString("title")

        DispatchQueue.main.async {
            guard let vc = self.bridge?.viewController else {
                call.reject("Nessuna vista", "no_view")
                return
            }

            let activity = UIActivityViewController(
                activityItems: [ShareItem(url: url, title: title)],
                applicationActivities: nil
            )
            activity.completionWithItemsHandler = { _, completed, _, _ in
                call.resolve(["completed": completed])
            }

            // iPad: il pannello è un popover e va ancorato (in alto a destra,
            // dove sta il tasto nella pagina).
            if let popover = activity.popoverPresentationController {
                popover.sourceView = vc.view
                let safeTop = vc.view.safeAreaInsets.top
                popover.sourceRect = CGRect(x: vc.view.bounds.maxX - 40, y: safeTop + 40, width: 1, height: 1)
                popover.permittedArrowDirections = .up
            }

            vc.present(activity, animated: true)
        }
    }
}

/// Link con titolo: la riga in cima al pannello mostra il titolo della pagina
/// invece del solo indirizzo.
private final class ShareItem: NSObject, UIActivityItemSource {
    let url: URL
    let title: String?

    init(url: URL, title: String?) {
        self.url = url
        self.title = title
    }

    func activityViewControllerPlaceholderItem(_ controller: UIActivityViewController) -> Any { url }

    func activityViewController(_ controller: UIActivityViewController, itemForActivityType activityType: UIActivity.ActivityType?) -> Any? { url }

    func activityViewController(_ controller: UIActivityViewController, subjectForActivityType activityType: UIActivity.ActivityType?) -> String { title ?? "" }

    func activityViewControllerLinkMetadata(_ controller: UIActivityViewController) -> LPLinkMetadata? {
        let metadata = LPLinkMetadata()
        metadata.originalURL = url
        metadata.url = url
        metadata.title = title
        return metadata
    }
}
