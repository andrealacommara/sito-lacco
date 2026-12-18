// ========================== NATIVE TAB BAR (APP iOS) ========================== //
// Bridge verso il plugin Swift locale ios/App/App/NativeTabBarPlugin.swift: una
// vera UITabBar di sistema. Se il guscio installato non ha il plugin (versioni
// vecchie), resta la tab bar web di AppTabBar.

import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from "@capacitor/core";

export type NativeTabItem = {
  id: string;
  title: string;
  /** Nome SF Symbol, es. "house". */
  icon: string;
  selectedIcon?: string;
};

interface NativeTabBarPlugin {
  show(options: {
    items: NativeTabItem[];
    selected?: string;
  }): Promise<{ height: number }>;
  select(options: { id: string }): Promise<void>;
  setStyle(options: { dark: boolean }): Promise<void>;
  hide(): Promise<void>;
  addListener(
    event: "select",
    listener: (data: { id: string }) => void,
  ): Promise<PluginListenerHandle>;
}

export const NativeTabBar = registerPlugin<NativeTabBarPlugin>("NativeTabBar");

export const hasNativeTabBar = Capacitor.isPluginAvailable("NativeTabBar");
