import { tabStorage } from "@zoonk/learn/_utils/device-storage";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { useState } from "react";

/** What this tab keeps under `key`, and how to keep something else. The server's draw has nothing. */
export function useTabValue(key: string): [string | null, (value: string) => void] {
  const [now, setNow] = useState<string | null>(null);

  const kept = useBrowserValue(
    () => tabStorage.get(key),
    () => null,
  );

  function keep(value: string) {
    tabStorage.set(key, value);
    setNow(value);
  }

  return [now ?? kept, keep];
}
