// ========================== MAIN IMPORTS ========================== //
import {
  ComponentType,
  createElement,
  lazy,
  LazyExoticComponent,
  useState,
} from "react";

type LazyComponent<T extends ComponentType<any>> = LazyExoticComponent<T> & {
  preload: () => Promise<unknown>;
};

// ========================== UTILITY: lazyWithPreload ========================== //
// Wraps React.lazy and exposes a preload helper so chunks can be fetched ahead of navigation.
// Once the chunk is loaded the page is rendered directly: React.lazy would still
// suspend on its first render and keep the fallback for at least 300 ms, which
// shows up as a blank page on the first visit even after a preload.
export function lazyWithPreload<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
): LazyComponent<T> {
  let loaded: T | undefined;
  const load = () =>
    factory().then((module) => {
      loaded = module.default;

      return module;
    });
  const LazyPage = lazy(load);

  function Page(props: Record<string, unknown>) {
    const [Component] = useState<ComponentType<any>>(() => loaded ?? LazyPage);

    return createElement(Component, props);
  }

  return Object.assign(Page, { preload: load }) as unknown as LazyComponent<T>;
}
