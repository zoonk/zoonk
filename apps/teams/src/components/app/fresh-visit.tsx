"use client";

import { useRouter } from "next/navigation";
import { Fragment } from "react";

/**
 * Around what somebody types, picks or makes on a page. Next.js keeps the last pages as they were left, also for
 * whoever opens one again by a link, so a form would start with the last one's answers. Here a fresh opening starts
 * clean, and Back and Forward still find a draft.
 *
 * It goes inside the page's `Suspense`, around the piece that holds it, so nothing else loads again. A new query in
 * the address isn't a fresh opening: a search or a filter keeps what's picked. A sheet that closes needs none.
 */
export function FreshVisit({ children }: { children: React.ReactNode }) {
  const { bfcacheId } = useRouter();
  return <Fragment key={bfcacheId}>{children}</Fragment>;
}
