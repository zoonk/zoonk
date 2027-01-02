"use client";

import { useSelectedLayoutSegment } from "next/navigation";

/** Tells the split's two sides, which come after it, that the address names no setting. */
export function ListAloneMark() {
  return useSelectedLayoutSegment() === null && <span className="peer" data-list-alone="" hidden />;
}
