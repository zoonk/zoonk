import { type OwnSearch } from "@zoonk/core/schools/ask/open-own-search";
import { type SearchStart } from "@zoonk/core/schools/ask/open-search";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { useCallback, useState } from "react";
import { openOwnSearchAction, openSearchAction } from "./search-actions";

export type Known = { own: OwnSearch | null; staff: SearchStart | null };

/**
 * What the box knows before anybody types, read again each time it opens. What was read before stays until
 * then, so the second time nobody waits.
 */
export function useSearchStart({ isStudent, schoolId }: { isStudent: boolean; schoolId: string }) {
  const language = useAppLocale();
  const [known, setKnown] = useState<Known>({ own: null, staff: null });

  const refresh = useCallback(async () => {
    const { data, error } = await safeAsync(async (): Promise<Known> =>
      isStudent
        ? { own: await openOwnSearchAction({ language }), staff: null }
        : { own: null, staff: await openSearchAction({ language, schoolId }) },
    );

    if (error) {
      logWarning("The search box opens without this person's classes", { error });
    }

    if (data?.own || data?.staff) {
      setKnown(data);
    }
  }, [isStudent, language, schoolId]);

  return { known, refresh };
}
