"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";

/** What a page's own pickers say goes in its address, and shows at once. */
export function usePickedPath<Shown extends object>(
  shown: Shown,
  getPath: (next: Shown) => `/${string}`,
): { isOpening: boolean; pick: (next: Partial<Shown>) => void; picked: Shown } {
  const router = useRouter();
  const [isOpening, startOpening] = useTransition();
  const [picked, setPicked] = useOptimistic(shown);

  const pick = (next: Partial<Shown>) => {
    const all = { ...picked, ...next };

    startOpening(() => {
      setPicked(all);
      router.replace(getPath(all), { scroll: false });
    });
  };

  return { isOpening, pick, picked };
}
