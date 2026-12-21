import UIKit
import Capacitor

// ====================== NATIVE TAB BAR ====================== //
// Vera UITabBar di sistema (su iOS 26 con l'effetto Liquid Glass) sopra la
// WebView. Le tab sono definite dal codice web (src/lib/nativeTabBar.ts):
//   show({ items: [{ id, title, icon, selectedIcon }], selected })
//   select({ id })            → evidenzia la tab della pagina corrente
//   setStyle({ dark })        → segue il tema del sito, non quello di sistema
//   hide()
// Al tocco emette l'evento "select" con { id }: la navigazione la fa React Router.
@objc(NativeTabBarPlugin)
public class NativeTabBarPlugin: CAPPlugin, CAPBridgedPlugin, UITabBarDelegate {
    public let identifier = "NativeTabBarPlugin"
    public let jsName = "NativeTabBar"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "select", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setStyle", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hide", returnType: CAPPluginReturnPromise)
    ]

    private var tabBar: UITabBar?
    private var ids: [String] = []

    // Rosso del brand (--danger del sito): più scuro in chiaro, più acceso in scuro.
    private let brandTint = UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor(red: 0.953, green: 0.071, blue: 0.377, alpha: 1)
            : UIColor(red: 0.761, green: 0.055, blue: 0.302, alpha: 1)
    }

    private func ensureTabBar(in view: UIView) -> UITabBar {
        if let bar = tabBar { return bar }

        let bar = UITabBar()
        bar.translatesAutoresizingMaskIntoConstraints = false
        bar.delegate = self
        bar.tintColor = brandTint
        view.addSubview(bar)
        // Ancorata al bordo inferiore: UITabBar si estende da sola nella safe area
        // del home indicator.
        NSLayoutConstraint.activate([
            bar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            bar.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        tabBar = bar
        attachScrollEdgeEffect(to: bar)

        return bar
    }

    // Leggibilità come nelle app Apple (iOS 26+): lo "scroll edge effect" di
    // sistema sfuma e sfoca il contenuto della WebView che scorre sotto la barra.
    // Senza UITabBarController va collegato a mano allo scroll view della pagina.
    private func attachScrollEdgeEffect(to bar: UITabBar) {
        guard #available(iOS 26.0, *), let scrollView = bridge?.webView?.scrollView else { return }

        let interaction = UIScrollEdgeElementContainerInteraction()
        interaction.scrollView = scrollView
        interaction.edge = .bottom
        bar.addInteraction(interaction)
    }

    private func selectItem(_ id: String?) {
        guard let bar = tabBar, let id = id, let index = ids.firstIndex(of: id) else { return }
        bar.selectedItem = bar.items?[index]
    }

    @objc func show(_ call: CAPPluginCall) {
        let items = call.getArray("items", JSObject.self) ?? []
        let selected = call.getString("selected")

        DispatchQueue.main.async {
            guard let view = self.bridge?.viewController?.view else {
                call.reject("View not available")
                return
            }
            let bar = self.ensureTabBar(in: view)

            self.ids = items.compactMap { $0["id"] as? String }
            bar.items = items.enumerated().map { index, item in
                let icon = item["icon"] as? String ?? "circle"
                let tab = UITabBarItem(
                    title: item["title"] as? String,
                    image: UIImage(systemName: icon),
                    selectedImage: UIImage(systemName: item["selectedIcon"] as? String ?? icon)
                )
                tab.tag = index
                return tab
            }
            self.selectItem(selected)
            bar.isHidden = false
            view.bringSubviewToFront(bar)
            (self.bridge?.viewController as? AppViewController)?.keepSplashOnTop()
            view.layoutIfNeeded()
            call.resolve(["height": bar.frame.height])
        }
    }

    @objc func select(_ call: CAPPluginCall) {
        let id = call.getString("id")

        DispatchQueue.main.async {
            self.selectItem(id)
            call.resolve()
        }
    }

    @objc func setStyle(_ call: CAPPluginCall) {
        let dark = call.getBool("dark", false)

        DispatchQueue.main.async {
            self.tabBar?.overrideUserInterfaceStyle = dark ? .dark : .light
            call.resolve()
        }
    }

    @objc func hide(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.tabBar?.isHidden = true
            call.resolve()
        }
    }

    // MARK: UITabBarDelegate
    public func tabBar(_ tabBar: UITabBar, didSelect item: UITabBarItem) {
        guard ids.indices.contains(item.tag) else { return }
        UISelectionFeedbackGenerator().selectionChanged()
        notifyListeners("select", data: ["id": ids[item.tag]])
    }
}
