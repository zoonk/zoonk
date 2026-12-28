"use client";

import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "../../i18n/navigation";
import { OWN_PAGE_PATH } from "../person-href";

/**
 * Goes on to the address others know, for whoever came to `/page` or chose their username there, and
 * lets go of the step the address asked for. That's another page to the router, which starts the
 * screen over, so it's called as the last sheet closes.
 */
export function useOwnAddress(home: string) {
  const pathname = usePathname();
  const router = useRouter();
  const hasAsked = useSearchParams().has("do");

  return () => {
    const isElsewhere = pathname === OWN_PAGE_PATH || pathname.startsWith(`${OWN_PAGE_PATH}/`);

    if (hasAsked || (isElsewhere && home !== OWN_PAGE_PATH)) {
      const tab = isElsewhere ? pathname.slice(OWN_PAGE_PATH.length) : "";
      router.replace(`${home}${tab}`, { scroll: false });
    }
  };
}
