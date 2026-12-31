"use client";

import { useState } from "react";

/** The row's own id, or one made as its sheet opens, so sending it twice adds it once. */
export function useRowId(id?: string): string {
  // oxlint-disable-next-line react/hook-use-state -- It's made once and never changes.
  const [rowId] = useState(() => id ?? crypto.randomUUID());
  return rowId;
}
