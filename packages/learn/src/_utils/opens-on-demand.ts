"use client";

import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { useState } from "react";
import { useLoadFailed } from "./use-load-failed";

/**
 * A hook for what a press opens over the page, whose code loads once the page is there. It stays drawn
 * after the first press, so it can close with its motion, and one that can't load closes and says so.
 */
export function createOpensOnDemand<T>(importer: () => Promise<T>) {
  const code = createOnDemand(importer);

  return function useOpensOnDemand() {
    const loadFailed = useLoadFailed();
    const [isOpen, setIsOpen] = useState<boolean | null>(null);
    const loaded = code.useModule({ enabled: isOpen !== null });
    code.useLoadAfterPage();

    async function open() {
      setIsOpen(true);

      if (!(await code.load())) {
        setIsOpen(false);
        loadFailed();
      }
    }

    return {
      isOpen: isOpen === true,
      loaded,
      setOpen: (opens: boolean) => (opens ? void open() : setIsOpen(false)),
    };
  };
}
