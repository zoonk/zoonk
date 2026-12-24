import { type OwnSearch } from "@zoonk/core/schools/ask/open-own-search";
import { type SearchStart } from "@zoonk/core/schools/ask/open-search";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useCallback, useState } from "react";
import { readOwn, readStart } from "./search-requests";

export type Known = { own: OwnSearch | null; staff: SearchStart | null };

/**
 * What the box knows before anybody types, read again each time it opens. What was read before stays until
 * then, so the second time nobody waits.
 */
export function useSearchStart({ isStudent, schoolId }: { isStudent: boolean; schoolId: string }) {
  const language = useAppLocale();
  const [known, setKnown] = useState<Known>({ own: null, staff: null });

  const refresh = useCallback(async () => {
    const read: Known = isStudent
      ? { own: await readOwn({ language }), staff: null }
      : { own: null, staff: await readStart({ language, schoolId }) };

    if (read.own || read.staff) {
      setKnown(read);
    }
  }, [isStudent, language, schoolId]);

  return { known, refresh };
}
