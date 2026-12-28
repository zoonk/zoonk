"use client";

import { pickByChild } from "@/lib/pick-by-child";
import { WithPathname } from "@zoonk/learner-web/frame/with-pathname";

/** What's about the school the menu shows, which isn't there on the pages of a child who studies at another. */
export function OwnSchoolOnly({
  childIds,
  children,
}: {
  childIds: readonly string[];
  children: React.ReactNode;
}) {
  const elsewhere = Object.fromEntries(childIds.map((id) => [id, true]));

  return <WithPathname>{(pathname) => !pickByChild(pathname, elsewhere) && children}</WithPathname>;
}
