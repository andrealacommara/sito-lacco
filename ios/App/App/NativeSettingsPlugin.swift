import SwiftUI
import UIKit
import Capacitor

// ====================== NATIVE SETTINGS SCREEN ====================== //
// Schermata "Impostazioni" nativa (SwiftUI, lista raggruppata come l'app
// Impostazioni di iOS) mostrata sopra la WebView quando è attiva la tab
// omonima. Il contenuto arriva dal codice web (src/lib/nativeSettings.ts):
//   show/update({ title, sections: [{ id, header?, footer?, rows: [...] }] })
//   row: { id, kind: "toggle" | "link" | "external", title, subtitle?,
//          icon? (SF Symbol), image? (asset del catalogo), value?, disabled? }
//   hide(), setStyle({ dark }), openSystemSettings()
// Eventi verso il web: "toggle" { id, value } e "select" { id }.

struct SettingsRow: Identifiable {
    let id: String
    let kind: String
    let title: String
    let subtitle: String?
    let icon: String?
    let image: String?
    var value: Bool
    let disabled: Bool
}

struct SettingsSection: Identifiable {
    let id: String
    let header: String?
    let footer: String?
    var rows: [SettingsRow]
}

final class SettingsModel: ObservableObject {
    @Published var title = "Impostazioni"
    @Published var sections: [SettingsSection] = []
    var onToggle: ((String, Bool) -> Void)?
    var onSelect: ((String) -> Void)?

    // Aggiornamento ottimistico: lo switch si muove subito, poi il web conferma
    // (o corregge, per esempio se l'utente nega il permesso) con update().
    func setValue(_ id: String, _ value: Bool) {
        for s in sections.indices {
            if let r = sections[s].rows.firstIndex(where: { $0.id == id }) {
                sections[s].rows[r].value = value
            }
        }
        onToggle?(id, value)
    }

    func apply(title: String?, sections raw: [JSObject]) {
        if let title = title { self.title = title }
        sections = raw.map { section in
            let rows = (section["rows"] as? [JSObject] ?? []).map { row in
                SettingsRow(
                    id: row["id"] as? String ?? UUID().uuidString,
                    kind: row["kind"] as? String ?? "link",
                    title: row["title"] as? String ?? "",
                    subtitle: row["subtitle"] as? String,
                    icon: row["icon"] as? String,
                    image: row["image"] as? String,
                    value: row["value"] as? Bool ?? false,
                    disabled: row["disabled"] as? Bool ?? false
                )
            }
            return SettingsSection(
                id: section["id"] as? String ?? UUID().uuidString,
                header: section["header"] as? String,
                footer: section["footer"] as? String,
                rows: rows
            )
        }
    }
}

struct NativeSettingsView: View {
    @ObservedObject var model: SettingsModel

    private let brand = Color(UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor(red: 0.953, green: 0.071, blue: 0.377, alpha: 1)
            : UIColor(red: 0.761, green: 0.055, blue: 0.302, alpha: 1)
    })

    private let groupedBackground = Color(UIColor.systemGroupedBackground)

    var body: some View {
        NavigationStack {
            List {
                ForEach(model.sections) { section in
                    Section {
                        ForEach(section.rows) { row in
                            rowView(row)
                        }
                    } header: {
                        if let header = section.header { Text(header) }
                    } footer: {
                        if let footer = section.footer { Text(footer) }
                    }
                }
            }
            .listStyle(.insetGrouped)
            // Spazio extra in fondo: a fine scorrimento l'ultima riga resta
            // sopra la sfumatura.
            .safeAreaInset(edge: .bottom) { Color.clear.frame(height: 28) }
            .navigationTitle(model.title)
            .compactLargeTitle()
        }
        // Su iPad e Mac l'elenco a tutta larghezza era dispersivo: colonna
        // centrata (titolo compreso), come nelle Impostazioni di sistema.
        .frame(maxWidth: 720)
        .frame(maxWidth: .infinity)
        .background(groupedBackground.ignoresSafeArea())
        // Le righe che scorrono sotto la tab bar (trasparente) sfumano nello
        // sfondo: sfumatura di 52 pt che parte 28 pt sopra la barra.
        .overlay {
            GeometryReader { geo in
                VStack(spacing: 0) {
                    Spacer(minLength: 0)
                    LinearGradient(
                        colors: [groupedBackground.opacity(0), groupedBackground],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                    .frame(height: 52)
                    groupedBackground
                        .frame(height: max(0, geo.safeAreaInsets.bottom + 28 - 52))
                }
                .ignoresSafeArea(edges: .bottom)
            }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        }
        .tint(brand)
    }

    @ViewBuilder
    private func rowView(_ row: SettingsRow) -> some View {
        if row.kind == "toggle" {
            Toggle(isOn: Binding(
                get: { row.value },
                set: { model.setValue(row.id, $0) }
            )) {
                label(row)
            }
            .disabled(row.disabled)
        } else {
            Button {
                model.onSelect?(row.id)
            } label: {
                HStack {
                    label(row)
                    Spacer()
                    Image(systemName: row.kind == "external" ? "arrow.up.right" : "chevron.right")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.tertiary)
                }
                .contentShape(Rectangle())
            }
            .foregroundStyle(.primary)
        }
    }

    private func label(_ row: SettingsRow) -> some View {
        HStack(spacing: 12) {
            if let image = row.image {
                Image(image)
                    .resizable()
                    .renderingMode(.template)
                    .scaledToFit()
                    .frame(width: 24, height: 24)
                    .foregroundStyle(.secondary)
            } else if let icon = row.icon {
                Image(systemName: icon)
                    .frame(width: 24)
                    .foregroundStyle(.secondary)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(row.title)
                if let subtitle = row.subtitle {
                    Text(subtitle)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
        }
    }
}

@objc(NativeSettingsPlugin)
public class NativeSettingsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeSettingsPlugin"
    public let jsName = "NativeSettings"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hide", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setStyle", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSystemSettings", returnType: CAPPluginReturnPromise)
    ]

    private let model = SettingsModel()
    private var host: UIHostingController<NativeSettingsView>?

    override public func load() {
        model.onToggle = { [weak self] id, value in
            self?.notifyListeners("toggle", data: ["id": id, "value": value])
        }
        model.onSelect = { [weak self] id in
            self?.notifyListeners("select", data: ["id": id])
        }
    }

    private func ensureHost() -> UIHostingController<NativeSettingsView>? {
        if let host = host { return host }
        guard let parent = bridge?.viewController, let view = parent.view else { return nil }

        let controller = UIHostingController(rootView: NativeSettingsView(model: model))
        controller.view.translatesAutoresizingMaskIntoConstraints = false
        // La tab bar nativa copre il fondo: la lista deve poter scorrere oltre.
        controller.additionalSafeAreaInsets.bottom = 49
        parent.addChild(controller)
        view.addSubview(controller.view)
        NSLayoutConstraint.activate([
            controller.view.topAnchor.constraint(equalTo: view.topAnchor),
            controller.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            controller.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            controller.view.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])
        controller.didMove(toParent: parent)
        controller.view.isHidden = true
        host = controller

        return controller
    }

    private func apply(_ call: CAPPluginCall) {
        model.apply(
            title: call.getString("title"),
            sections: call.getArray("sections", JSObject.self) ?? []
        )
    }

    @objc func show(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.apply(call)
            guard let host = self.ensureHost(), let view = host.view.superview else {
                call.reject("View not available")
                return
            }
            host.view.isHidden = false
            view.bringSubviewToFront(host.view)
            // La tab bar resta sopra la schermata.
            if let tabBar = view.subviews.first(where: { $0 is UITabBar }) {
                view.bringSubviewToFront(tabBar)
            }
            call.resolve()
        }
    }

    @objc func update(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.apply(call)
            call.resolve()
        }
    }

    @objc func hide(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.host?.view.isHidden = true
            call.resolve()
        }
    }

    @objc func setStyle(_ call: CAPPluginCall) {
        let dark = call.getBool("dark", false)

        DispatchQueue.main.async {
            _ = self.ensureHost()
            self.host?.overrideUserInterfaceStyle = dark ? .dark : .light
            call.resolve()
        }
    }

    @objc func openSystemSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) {
                UIApplication.shared.open(url)
            }
            call.resolve()
        }
    }
}

// Titolo grande sulla stessa riga della barra (iOS 17+): senza, sopra il titolo
// restava la riga vuota della navigation bar.
private extension View {
    @ViewBuilder
    func compactLargeTitle() -> some View {
        if #available(iOS 17.0, *) {
            self.toolbarTitleDisplayMode(.inlineLarge)
        } else {
            self
        }
    }
}
