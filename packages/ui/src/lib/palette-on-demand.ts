import { afterPageLoad } from "@zoonk/utils/after-page-load";
import { useEffect, useState } from "react";
import { useShortcut } from "../hooks/use-keyboard";
import { listenForCommandPaletteRequest, openCommandPalette } from "./command-palette-event";
import { createOnDemand } from "./on-demand";

const ALWAYS = () => true;

/**
 * The hook that draws a palette whose code comes after the page's own and mounts the first time somebody asks for
 * it. Until then the key and the search buttons ask for it here. `canOpen` is read when they do.
 */
export function createPaletteOnDemand<Module>(importer: () => Promise<Module>) {
  const palette = createOnDemand(importer);

  return function usePaletteOnDemand({
    allowed = true,
    canOpen = ALWAYS,
  }: { allowed?: boolean; canOpen?: () => boolean } = {}): Module | null {
    const [requested, setRequested] = useState(false);
    const loaded = palette.useModule({ enabled: requested && allowed });
    const mounted = Boolean(loaded);

    // After the page's own scripts: an idle moment while they download would put the palette's first.
    useEffect(() => {
      if (canOpen()) {
        void afterPageLoad().then(() => palette.load());
      }
    }, [canOpen]);

    // Until the palette mounts and takes the key itself, the key asks for it.
    useShortcut("search", () => (canOpen() ? openCommandPalette() : false), { enabled: !mounted });

    useEffect(() => {
      if (mounted) {
        return;
      }

      return listenForCommandPaletteRequest(() => {
        void palette.load();
        setRequested(true);
      });
    }, [mounted]);

    return loaded;
  };
}
