import UIKit
import Capacitor

// ====================== NATIVE TAB BAR ====================== //
// Tab bar "a pillola" staccata dai bordi (stile Instagram): vetro di sistema
// (Liquid Glass su iOS 26+, materiale spesso sulle versioni precedenti), solo
// icone, tab attiva evidenziata da una capsula. Le tab sono definite dal codice
// web (src/lib/nativeTabBar.ts):
//   show({ items: [{ id, title, icon, selectedIcon }], selected })
//   select({ id })            → evidenzia la tab della pagina corrente
//   setStyle({ dark })        → segue il tema del sito, non quello di sistema
//   hide()
// Al tocco emette l'evento "select" con { id }: la navigazione la fa React Router.
// Il title non è disegnato ma resta come etichetta VoiceOver.

final class PillTabBar: UIView {
    static let height: CGFloat = 60
    /// Quanto la pillola entra nella safe area del home indicator.
    static let safeAreaOverlap: CGFloat = 8

    var onSelect: ((Int) -> Void)?

    private let effectView: UIVisualEffectView
    private let highlight = UIView()
    private let stack = UIStackView()
    private var buttons: [UIButton] = []
    private var icons: [(normal: String, selected: String)] = []
    private(set) var selectedIndex: Int?

    override init(frame: CGRect) {
        if #available(iOS 26.0, *) {
            let glass = UIGlassEffect()
            glass.isInteractive = true
            // Vetro più coprente, come la barra di Instagram.
            glass.tintColor = UIColor.systemBackground.withAlphaComponent(0.55)
            effectView = UIVisualEffectView(effect: glass)
        } else {
            effectView = UIVisualEffectView(effect: UIBlurEffect(style: .systemThickMaterial))
        }
        super.init(frame: frame)

        layer.shadowColor = UIColor.black.cgColor
        layer.shadowOpacity = 0.12
        layer.shadowRadius = 16
        layer.shadowOffset = CGSize(width: 0, height: 4)

        effectView.translatesAutoresizingMaskIntoConstraints = false
        effectView.layer.cornerRadius = Self.height / 2
        effectView.layer.cornerCurve = .continuous
        effectView.clipsToBounds = true
        addSubview(effectView)

        highlight.backgroundColor = UIColor.label.withAlphaComponent(0.08)
        highlight.layer.cornerCurve = .continuous
        highlight.isUserInteractionEnabled = false
        highlight.alpha = 0
        effectView.contentView.addSubview(highlight)

        stack.translatesAutoresizingMaskIntoConstraints = false
        stack.axis = .horizontal
        stack.distribution = .fillEqually
        effectView.contentView.addSubview(stack)

        NSLayoutConstraint.activate([
            effectView.topAnchor.constraint(equalTo: topAnchor),
            effectView.bottomAnchor.constraint(equalTo: bottomAnchor),
            effectView.leadingAnchor.constraint(equalTo: leadingAnchor),
            effectView.trailingAnchor.constraint(equalTo: trailingAnchor),
            stack.topAnchor.constraint(equalTo: effectView.contentView.topAnchor, constant: 6),
            stack.bottomAnchor.constraint(equalTo: effectView.contentView.bottomAnchor, constant: -6),
            stack.leadingAnchor.constraint(equalTo: effectView.contentView.leadingAnchor, constant: 6),
            stack.trailingAnchor.constraint(equalTo: effectView.contentView.trailingAnchor, constant: -6)
        ])
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    func setItems(_ items: [(title: String?, icon: String, selectedIcon: String)]) {
        buttons.forEach { $0.removeFromSuperview() }
        icons = items.map { ($0.icon, $0.selectedIcon) }
        buttons = items.enumerated().map { index, item in
            let button = UIButton(type: .system)
            button.tag = index
            button.tintColor = .label
            button.accessibilityLabel = item.title
            button.accessibilityTraits = [.button]
            button.addTarget(self, action: #selector(tapped(_:)), for: .touchUpInside)
            stack.addArrangedSubview(button)
            return button
        }
        refreshIcons()
    }

    func select(_ index: Int?, animated: Bool) {
        selectedIndex = index
        refreshIcons()
        let update = { self.layoutHighlight() }
        if animated {
            UIView.animate(
                withDuration: 0.35, delay: 0, usingSpringWithDamping: 0.8,
                initialSpringVelocity: 0, options: [.beginFromCurrentState], animations: update
            )
        } else {
            update()
        }
    }

    private func refreshIcons() {
        let config = UIImage.SymbolConfiguration(pointSize: 21, weight: .medium)
        for (index, button) in buttons.enumerated() {
            let isSelected = index == selectedIndex
            let name = isSelected ? icons[index].selected : icons[index].normal
            button.setImage(UIImage(systemName: name, withConfiguration: config), for: .normal)
            button.accessibilityTraits = isSelected ? [.button, .selected] : [.button]
        }
    }

    private func layoutHighlight() {
        guard let index = selectedIndex, buttons.indices.contains(index) else {
            highlight.alpha = 0
            return
        }
        stack.layoutIfNeeded()
        let frame = stack.convert(buttons[index].frame, to: effectView.contentView)
        highlight.frame = frame
        highlight.layer.cornerRadius = frame.height / 2
        highlight.alpha = 1
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        layer.shadowPath = UIBezierPath(
            roundedRect: bounds, cornerRadius: Self.height / 2
        ).cgPath
        layoutHighlight()
    }

    @objc private func tapped(_ sender: UIButton) {
        onSelect?(sender.tag)
    }
}

@objc(NativeTabBarPlugin)
public class NativeTabBarPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeTabBarPlugin"
    public let jsName = "NativeTabBar"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "select", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setStyle", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hide", returnType: CAPPluginReturnPromise)
    ]

    private var tabBar: PillTabBar?
    private var ids: [String] = []

    private func ensureTabBar(in view: UIView) -> PillTabBar {
        if let bar = tabBar { return bar }

        let bar = PillTabBar()
        bar.translatesAutoresizingMaskIntoConstraints = false
        bar.onSelect = { [weak self] index in
            guard let self = self, self.ids.indices.contains(index) else { return }
            UISelectionFeedbackGenerator().selectionChanged()
            self.notifyListeners("select", data: ["id": self.ids[index]])
        }
        view.addSubview(bar)

        // Staccata dai bordi; larghezza limitata su iPad e Mac. Sui dispositivi
        // con home indicator entra un po' nella safe area, sugli altri resta a
        // 10 pt dal fondo.
        let side = bar.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 20)
        side.priority = .defaultHigh
        let safeBottom = bar.bottomAnchor.constraint(
            equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: PillTabBar.safeAreaOverlap
        )
        safeBottom.priority = .defaultHigh
        NSLayoutConstraint.activate([
            bar.heightAnchor.constraint(equalToConstant: PillTabBar.height),
            bar.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            bar.widthAnchor.constraint(lessThanOrEqualToConstant: 440),
            bar.leadingAnchor.constraint(greaterThanOrEqualTo: view.leadingAnchor, constant: 20),
            side,
            safeBottom,
            bar.bottomAnchor.constraint(lessThanOrEqualTo: view.bottomAnchor, constant: -10)
        ])
        tabBar = bar

        return bar
    }

    private func selectItem(_ id: String?, animated: Bool) {
        guard let bar = tabBar else { return }
        bar.select(id.flatMap { ids.firstIndex(of: $0) }, animated: animated)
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
            bar.setItems(items.map { item in
                let icon = item["icon"] as? String ?? "circle"
                return (
                    title: item["title"] as? String,
                    icon: icon,
                    selectedIcon: item["selectedIcon"] as? String ?? icon
                )
            })
            bar.isHidden = false
            view.bringSubviewToFront(bar)
            view.layoutIfNeeded()
            self.selectItem(selected, animated: false)
            call.resolve(["height": bar.frame.height])
        }
    }

    @objc func select(_ call: CAPPluginCall) {
        let id = call.getString("id")

        DispatchQueue.main.async {
            self.selectItem(id, animated: true)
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
}
