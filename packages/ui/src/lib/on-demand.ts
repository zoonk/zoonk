import { afterPageLoad } from "@zoonk/utils/after-page-load";
import {
  type ReactNode,
  createContext,
  createElement,
  use,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { useIsMounted } from "../hooks/use-is-mounted";

/** Set where a fallback above already covers loading code, so on-demand modules wait there. */
export const OnDemandWaitContext = createContext(false);

export type OnDemand<T> = {
  getLoaded: () => T | null;
  /** Settles as null when its chunk can't load (offline, a stale deploy). */
  load: () => Promise<T | null>;
  /** Asks for it once the page's own scripts are here, so a tap finds it loaded. */
  useLoadAfterPage: (options?: { enabled?: boolean }) => void;
  /**
   * Server rendering, hydration, `wait` and an `OnDemandWaitContext` suspend until it's here;
   * elsewhere it's null while it loads. Hydration waits through a failed load, so what the server
   * drew stays.
   */
  useModule: (options?: { enabled?: boolean; wait?: boolean }) => T | null;
  /**
   * For a part that stays while pages change, such as the app's bars. Until the code is here, what
   * the server drew stays as plain HTML: its links work, and a press on a button waits for the live
   * one. Nothing suspends in the browser: a waiting part there holds back every navigation, and a
   * change above it takes the server's HTML away.
   * Null while there's nothing of the server's to keep. `asks` is false for what may never be needed.
   */
  useTakeover: (options?: {
    asks?: boolean;
    enabled?: boolean;
  }) => ((render: (loaded: T) => ReactNode) => ReactNode) | null;
  /**
   * Suspends until it's here. When the load it waited on fails, it throws that error to the nearest
   * error boundary; an earlier failed load, such as a preload, only makes it try again.
   */
  useRequiredModule: () => T;
};

type Failure = { error: unknown };

const isServer = typeof document === "undefined";

const FIRST_WAIT_MS = 3000;
const LONGEST_WAIT_MS = 60_000;

function drawLive(children: ReactNode): ReactNode {
  return createElement("div", { className: "contents", key: "live" }, children);
}

/** React leaves an element's own HTML as it finds it, so an empty one keeps what the server drew. */
function keepDrawn(): ReactNode {
  return createElement("div", {
    className: "contents",
    dangerouslySetInnerHTML: { __html: "" },
    key: "drawn",
    suppressHydrationWarning: true,
  });
}

/** The connection is back, somebody pressed, or `wait` went by: worth asking for the code again. */
function nextChance(wait: number): Promise<void> {
  return new Promise((resolve) => {
    const done = new AbortController();

    const go = () => {
      done.abort();
      resolve();
    };

    const timer = setTimeout(go, wait);
    done.signal.addEventListener("abort", () => clearTimeout(timer));
    addEventListener("online", go, { signal: done.signal });
    addEventListener("pointerdown", go, { capture: true, signal: done.signal });
  });
}

export function createOnDemand<T>(importer: () => Promise<T>): OnDemand<T> {
  const state: {
    asking: Promise<void> | null;
    failure: Failure | null;
    listeners: Set<() => void>;
    load: Promise<T | null> | null;
    loaded: T | null;
    waitedFailure: Failure | null;
  } = {
    asking: null,
    failure: null,
    listeners: new Set(),
    load: null,
    loaded: null,
    waitedFailure: null,
  };

  function load(): Promise<T | null> {
    if (!state.load) {
      state.waitedFailure = null;

      state.load = importer().then(
        (module) => {
          state.loaded = module;
          state.failure = null;
          arrival.resolve(null);
          state.listeners.forEach((listener) => listener());
          return module;
        },
        (error: unknown) => {
          // The next load tries again; meanwhile nothing waits on code that isn't coming.
          state.failure = { error };
          state.load = null;
          return null;
        },
      );
    }

    return state.load;
  }

  const arrival = Promise.withResolvers<null>();

  async function ask(wait: number): Promise<void> {
    if (!(await load())) {
      await nextChance(wait);
      await ask(Math.min(wait * 2, LONGEST_WAIT_MS));
    }
  }

  /** Settles only with the code: a load that fails is asked for again. */
  function askUntilHere(): Promise<null> {
    state.asking ??= ask(FIRST_WAIT_MS);
    return arrival.promise;
  }

  function getLoaded(): T | null {
    return state.loaded;
  }

  function subscribe(listener: () => void): () => void {
    state.listeners.add(listener);
    return () => state.listeners.delete(listener);
  }

  function useModule({ enabled = true, wait }: { enabled?: boolean; wait?: boolean } = {}) {
    const loaded = useSyncExternalStore(subscribe, getLoaded, getLoaded);
    const waitsAbove = use(OnDemandWaitContext);
    const hydrating = !useIsMounted();
    const missing = enabled && !loaded;

    useEffect(() => {
      if (missing) {
        void load();
      }
    }, [missing]);

    if (missing && hydrating && !isServer) {
      // oxlint-disable-next-line typescript/only-throw-error -- Suspense's contract, as below.
      throw askUntilHere();
    }

    if (missing && !state.failure && (hydrating || (wait ?? waitsAbove))) {
      // oxlint-disable-next-line typescript/only-throw-error -- Suspense's contract, as `lazy` keeps it: React waits on the thrown load, then draws again.
      throw load();
    }

    return enabled ? loaded : null;
  }

  function useTakeover({
    asks = true,
    enabled = true,
  }: { asks?: boolean; enabled?: boolean } = {}) {
    const loaded = useSyncExternalStore(subscribe, getLoaded, getLoaded);
    const hydrating = !useIsMounted();
    const missing = enabled && !loaded;
    const [isKept, setIsKept] = useState(missing && hydrating);

    if (isKept && !enabled) {
      setIsKept(false);
    }

    useEffect(() => {
      if (missing && asks) {
        void askUntilHere();
      }
    }, [asks, missing]);

    if (missing && isServer && !state.failure) {
      // oxlint-disable-next-line typescript/only-throw-error -- Suspense's contract, as in useModule.
      throw load();
    }

    if (enabled && loaded) {
      return (render: (module: T) => ReactNode) => drawLive(render(loaded));
    }

    return enabled && isKept ? keepDrawn : null;
  }

  function useLoadAfterPage({ enabled = true }: { enabled?: boolean } = {}) {
    useEffect(() => {
      if (enabled) {
        void afterPageLoad().then(load);
      }
    }, [enabled]);
  }

  async function waitForLoad() {
    if (!(await load())) {
      state.waitedFailure = state.failure;
    }
  }

  function useRequiredModule(): T {
    const loaded = useSyncExternalStore(subscribe, getLoaded, getLoaded);

    if (loaded) {
      return loaded;
    }

    if (state.waitedFailure) {
      throw state.waitedFailure.error;
    }

    // oxlint-disable-next-line typescript/only-throw-error -- Suspense's contract, as in useModule.
    throw waitForLoad();
  }

  return { getLoaded, load, useLoadAfterPage, useModule, useRequiredModule, useTakeover };
}
