import UIKit
import Photos
import Capacitor

// ====================== NATIVE PHOTOS ====================== //
// Il codice web (src/lib/savePhoto.ts) chiama saveImage({ url }) al posto del
// download: la foto originale viene scaricata e aggiunta al rullino.
// Permesso "solo aggiunta" (NSPhotoLibraryAddUsageDescription): l'app non legge
// mai la libreria. Se l'accesso è negato, un avviso porta alle Impostazioni.
@objc(NativePhotosPlugin)
public class NativePhotosPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativePhotosPlugin"
    public let jsName = "NativePhotos"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "saveImage", returnType: CAPPluginReturnPromise)
    ]

    @objc func saveImage(_ call: CAPPluginCall) {
        guard let raw = call.getString("url"), let url = URL(string: raw),
              url.scheme == "https" else {
            call.reject("URL non valido", "invalid_url")
            return
        }

        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else {
                DispatchQueue.main.async { self.showDeniedAlert() }
                call.reject("Accesso alle Foto negato", "denied")
                return
            }

            URLSession.shared.dataTask(with: url) { data, response, error in
                guard let data, error == nil,
                      (response as? HTTPURLResponse)?.statusCode == 200,
                      UIImage(data: data) != nil else {
                    call.reject("Download non riuscito", "download_failed")
                    return
                }

                PHPhotoLibrary.shared().performChanges({
                    let options = PHAssetResourceCreationOptions()
                    options.originalFilename = url.lastPathComponent
                    PHAssetCreationRequest.forAsset()
                        .addResource(with: .photo, data: data, options: options)
                }) { success, _ in
                    DispatchQueue.main.async {
                        if success {
                            UINotificationFeedbackGenerator().notificationOccurred(.success)
                            call.resolve()
                        } else {
                            call.reject("Salvataggio non riuscito", "save_failed")
                        }
                    }
                }
            }.resume()
        }
    }

    private func showDeniedAlert() {
        guard let vc = bridge?.viewController else { return }
        let alert = UIAlertController(
            title: "Accesso alle Foto disattivato",
            message: "Per salvare le foto nel rullino, consenti a Lacco di aggiungere foto in Impostazioni.",
            preferredStyle: .alert
        )
        alert.addAction(UIAlertAction(title: "Annulla", style: .cancel))
        alert.addAction(UIAlertAction(title: "Impostazioni", style: .default) { _ in
            if let settings = URL(string: UIApplication.openSettingsURLString) {
                UIApplication.shared.open(settings)
            }
        })
        vc.present(alert, animated: true)
    }
}
