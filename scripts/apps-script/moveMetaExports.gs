// Google Apps Script — gira nell'account Google che riceve gli export Meta.
//
// Meta crea ogni giorno una cartella `meta-AAAA-Mes-GG-hh-mm-ss` nella radice del
// Drive. Questo script la sposta nella cartella "Instagram export", l'unica
// condivisa (in sola lettura) con il service account usato da Supabase: così
// Supabase non vede nient'altro del Drive.
//
// Setup: incollare in script.google.com, impostare TARGET_FOLDER_ID, eseguire
// una volta `setup` (crea il trigger orario e chiede le autorizzazioni).

// ID della cartella "Instagram export" (dall'URL: drive.google.com/drive/folders/<ID>).
const TARGET_FOLDER_ID = "INCOLLA_QUI_L_ID_DELLA_CARTELLA";

const META_FOLDER = /^meta-\d{4}-/;

function moveMetaExports() {
  const target = DriveApp.getFolderById(TARGET_FOLDER_ID);
  const folders = DriveApp.getRootFolder().getFolders();

  while (folders.hasNext()) {
    const folder = folders.next();

    if (META_FOLDER.test(folder.getName())) {
      folder.moveTo(target);
      console.log("Spostata " + folder.getName());
    }
  }
}

function setup() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === "moveMetaExports")
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("moveMetaExports").timeBased().everyHours(1).create();
  moveMetaExports();
}
