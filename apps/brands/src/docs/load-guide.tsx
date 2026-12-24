"use client";

import { useRouter } from "@/i18n/navigation";
import { useEffect } from "react";
import { DOC_SLUGS, getDocPath } from "./slugs";

/**
 * Loads the whole guide once a page of it is open: a few small pages. A link alone loads its page
 * when it comes into view, too late for a phone's tap right after a scroll.
 */
export function LoadGuide() {
  const router = useRouter();

  useEffect(() => {
    for (const slug of DOC_SLUGS) {
      router.prefetch(getDocPath(slug), { kind: "full" });
    }
  }, [router]);

  return null;
}
