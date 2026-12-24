import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useEffectEvent, useRef, useState } from "react";

const PAUSE_MS = 200;

/**
 * Whoever a sheet finds by name, asked once somebody stops typing. An answer to words they already changed is
 * dropped. A search that didn't get through isn't one that found nobody, so it's told apart: `failures` in a row.
 */
export function useFoundPeople<Found>({
  find,
  search,
}: {
  /** Null, or no answer at all, when it didn't get through. */
  find: (search: string) => Promise<readonly Found[] | null>;
  search: string;
}) {
  const [people, setPeople] = useState<readonly Found[] | null>(null);
  const [failures, setFailures] = useState(0);
  const latest = useRef(0);

  const load = async (words: string) => {
    latest.current += 1;
    const asked = latest.current;
    const { data, error } = await safeAsync(() => find(words));

    if (asked === latest.current) {
      setPeople(data);
      setFailures((before) => (error || !data ? before + 1 : 0));
    }
  };

  const loadNow = useEffectEvent(load);

  useEffect(() => {
    const timer = setTimeout(() => void loadNow(search), PAUSE_MS);

    return () => {
      latest.current += 1;
      clearTimeout(timer);
    };
  }, [search]);

  return { failures, people, retry: () => void load(search) };
}
