"use client";

import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";

/** The day a change went live, where the person reading is. */
export function ChangeDay({ at }: { at: Date | string }) {
  return useFormatMomentDate()(at);
}
