"use client";

import { useLoadFailed } from "@zoonk/learn/_utils/use-load-failed";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { type ComponentType, Suspense, useEffect, useEffectEvent } from "react";
import { loadWhenDrawn } from "./load-when-drawn";

type SheetProps = { onClose: () => void };

/**
 * A sheet or a dialog drawn only while it's open, whose code loads after the page. What opens it
 * spreads `opener`, so its code is asked for before the press lands, and a screen that shows it
 * calls `useLoadAfterPage`, since a phone's tap has no hover before it. `name` is its own.
 */
export function createOnDemandSheet<Props extends SheetProps>(
  name: string,
  importer: () => Promise<ComponentType<Props>>,
) {
  const sheet = createOnDemand(importer);
  const opener = loadWhenDrawn({ load: () => void sheet.load(), opens: name });

  function LoadedSheet(props: Props) {
    const Sheet = sheet.useModule();
    const loadFailed = useLoadFailed();

    const giveUp = useEffectEvent(() => {
      props.onClose();
      loadFailed();
    });

    useEffect(() => {
      let isOpen = true;

      void sheet.load().then((loaded) => {
        if (!loaded && isOpen) {
          giveUp();
        }
      });

      return () => {
        isOpen = false;
      };
    }, []);

    return Sheet && <Sheet {...props} />;
  }

  /** An address can open it, and then only it waits for its code, not the page under it. */
  function OnDemandSheet(props: Props) {
    return (
      <Suspense>
        <LoadedSheet {...props} />
      </Suspense>
    );
  }

  return { Sheet: OnDemandSheet, opener, useLoadAfterPage: sheet.useLoadAfterPage };
}
