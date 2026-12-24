"use client";

import { afterPageLoad } from "@zoonk/utils/after-page-load";
import { useEffect, useEffectEvent } from "react";
import { listenForCommandPaletteRequest, openCommandPalette } from "../lib/command-palette-event";
import { useShortcut } from "./use-keyboard";

/**
 * Loads an app's palette the first time somebody asks for it, by the key or by a button that opens it.
 * Once it's mounted, the palette takes both itself.
 */
export function usePaletteRequest({
  canOpen,
  isMounted,
  load,
  onRequest,
}: {
  /** Read at the press, since who's here may change on a page that stays. */
  canOpen: () => boolean;
  isMounted: boolean;
  load: () => Promise<unknown>;
  onRequest: () => void;
}): void {
  const preload = useEffectEvent(() => {
    if (canOpen()) {
      void afterPageLoad().then(load);
    }
  });

  const request = useEffectEvent(() => {
    void load();
    onRequest();
  });

  // After the page's own scripts: an idle moment while they download would put the palette's first.
  useEffect(() => preload(), []);

  useShortcut("search", () => (canOpen() ? openCommandPalette() : false), { enabled: !isMounted });

  useEffect(
    () => (isMounted ? undefined : listenForCommandPaletteRequest(() => request())),
    [isMounted],
  );
}
