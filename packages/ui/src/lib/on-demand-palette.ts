import { afterPageLoad } from "@zoonk/utils/after-page-load";
import { useEffect, useEffectEvent, useState } from "react";
import { useShortcut } from "../hooks/use-keyboard";
import { listenForCommandPaletteRequest, openCommandPalette } from "./command-palette-event";
import { createOnDemand } from "./on-demand";

const always = () => true;

type PaletteOptions = {
  /** Asked again at each press, since who's looking can change without a render. */
  canOpen?: () => boolean;
  isAllowed?: boolean;
  /** For whoever is likely to use it, it loads after the page's own scripts. */
  shouldPreload: () => boolean;
};

/**
 * A command palette whose code loads when its key or a search button asks for it, and opens once
 * it's here. The hook it makes is null until then.
 */
export function createOnDemandPalette<T>(importer: () => Promise<T>) {
  const palette = createOnDemand(importer);

  return function usePalette({
    canOpen = always,
    isAllowed = true,
    shouldPreload,
  }: PaletteOptions): T | null {
    const [requested, setRequested] = useState(false);
    const loaded = palette.useModule({ enabled: requested && isAllowed });
    const isHere = loaded !== null;

    const preload = useEffectEvent(() => {
      // An idle moment while the page's scripts download would put the palette's first.
      if (shouldPreload()) {
        void afterPageLoad().then(() => palette.load());
      }
    });

    useEffect(() => preload(), []);

    // Until the palette mounts and takes the key itself, the key asks for it.
    useShortcut("search", () => (canOpen() ? openCommandPalette() : false), { enabled: !isHere });

    useEffect(() => {
      if (isHere) {
        return;
      }

      return listenForCommandPaletteRequest(() => {
        void palette.load();
        setRequested(true);
      });
    }, [isHere]);

    return loaded;
  };
}
