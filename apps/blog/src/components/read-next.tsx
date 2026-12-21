"use client";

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

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A scrolling region needs a stop for the keyboard's arrows.
    <div aria-label={label} className="st-rail" role="region" tabIndex={0}>
      {others.map((item) => item.poster)}
    </div>
  );
}
