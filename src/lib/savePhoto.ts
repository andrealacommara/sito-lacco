// ========================== SAVE PHOTO (APP) ========================== //
// Nell'app iOS le foto non si scaricano come file: vanno nel rullino tramite il
// plugin nativo locale NativePhotos (ios/App/App/NativePhotosPlugin.swift).
// Sul web resta il normale link <a download>.

import { registerPlugin } from "@capacitor/core";

const NativePhotos = registerPlugin<{
  saveImage(options: { url: string }): Promise<void>;
}>("NativePhotos");

/**
 * Salva nel rullino la foto all'URL indicato (https, file originale su lacco.it).
 * true se salvata; false se annullata/negata (l'avviso lo mostra il nativo) o fallita.
 * Le build dell'app senza il plugin (il codice web arriva anche via aggiornamento
 * del bundle) ripiegano sul download classico.
 */
export async function savePhotoToLibrary(url: string): Promise<boolean> {
  try {
    await NativePhotos.saveImage({ url });

    return true;
  } catch (error) {
    if ((error as { code?: string }).code === "UNIMPLEMENTED") {
      const a = document.createElement("a");

      a.href = url;
      a.download = "";
      a.click();
    }

    return false;
  }
}
