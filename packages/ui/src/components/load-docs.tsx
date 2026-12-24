"use client";

import { type Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Loads a whole guide once a page of it is open: a few small pages. A link alone loads its page when it comes into
 * view, too late for a phone's tap right after a scroll. `paths` have their language in them.
 */
export function LoadDocs({ paths }: { paths: readonly Route[] }) {
  const router = useRouter();

  useEffect(() => {
    for (const path of paths) {
      router.prefetch(path, { kind: "full" });
    }
  }, [paths, router]);

  return null;
}
