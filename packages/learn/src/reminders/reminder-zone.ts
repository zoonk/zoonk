"use client";

import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useTimeZoneName } from "../_utils/locale";

/** Named only when it isn't the device's zone: only then does the reminder's time read on another clock. */
export function useOtherZoneName(timeZone: string): string | null {
  const name = useTimeZoneName(timeZone);
  const deviceZone = useBrowserValue(getLocalTimeZone, () => timeZone);

  return deviceZone === timeZone ? null : name;
}
