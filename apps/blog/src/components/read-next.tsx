"use client";

import { PosterRail } from "@zoonk/ui/components/poster-rail";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";

/** The newest posts in a row to scroll, without the one being read. */
export function ReadNext({
  label,
  posters,
}: {
  label: string;
  posters: readonly { id: string; poster: ReactNode }[];
}) {
  const pathname = usePathname();
  const others = posters.filter((item) => `/${item.id}` !== pathname);

  return <PosterRail label={label}>{others.map((item) => item.poster)}</PosterRail>;
}
