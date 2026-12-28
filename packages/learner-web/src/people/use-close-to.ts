"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { goBackTo } from "@zoonk/learn/shell/app-history";
import { useLayoutEffect, useState } from "react";
import { getPathname, useRouter } from "../i18n/navigation";

/** For a sheet at its own address: it closes at once, then the address goes back to `href`'s. */
export function useCloseTo(href: string) {
  const router = useRouter();
  const locale = useAppLocale();
  const [isOpen, setIsOpen] = useState(true);

  // Activity keeps state while the page hides, so the next visit finds the sheet open again.
  useLayoutEffect(() => () => setIsOpen(true), []);

  return {
    close: () => {
      setIsOpen(false);

      if (!goBackTo(getPathname({ href, locale }))) {
        router.replace(href, { scroll: false });
      }
    },
    isOpen,
  };
}
