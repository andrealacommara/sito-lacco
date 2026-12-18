// ========================== NATIVE SETTINGS (APP iOS) ========================== //
// Bridge verso il plugin Swift locale ios/App/App/NativeSettingsPlugin.swift:
// schermata Impostazioni in SwiftUI (lista raggruppata, switch nativi). Il
// contenuto lo decide il web (src/pages/settingsPage.tsx); i tocchi tornano qui
// come eventi. Senza plugin si usa la versione web della stessa pagina.

import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from "@capacitor/core";

export type SettingsRowSpec = {
  id: string;
  kind: "toggle" | "link" | "external";
  title: string;
  subtitle?: string;
  /** SF Symbol, es. "envelope". */
  icon?: string;
  /** Immagine del catalogo asset dell'app (es. "brand-spotify"). */
  image?: string;
  value?: boolean;
  disabled?: boolean;
};

export type SettingsSectionSpec = {
  id: string;
  header?: string;
  footer?: string;
  rows: SettingsRowSpec[];
};

export type SettingsSpec = { title: string; sections: SettingsSectionSpec[] };

interface NativeSettingsPlugin {
  show(spec: SettingsSpec): Promise<void>;
  update(spec: SettingsSpec): Promise<void>;
  hide(): Promise<void>;
  setStyle(options: { dark: boolean }): Promise<void>;
  openSystemSettings(): Promise<void>;
  addListener(
    event: "toggle",
    listener: (data: { id: string; value: boolean }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    event: "select",
    listener: (data: { id: string }) => void,
  ): Promise<PluginListenerHandle>;
}

export const NativeSettings =
  registerPlugin<NativeSettingsPlugin>("NativeSettings");

export const hasNativeSettings = Capacitor.isPluginAvailable("NativeSettings");
