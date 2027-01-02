import { type RefObject, useEffect, useRef } from "react";

/** For a strip of tiles: the one that's open scrolls into sight. */
export function useCurrentInView(isCurrent: boolean): RefObject<HTMLButtonElement | null> {
  const tile = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isCurrent) {
      tile.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [isCurrent]);

  return tile;
}
