"use client";

import { type PageSection } from "@zoonk/core/people/profile/inputs";
import { setPageVisibilityAction } from "./own-page-actions";
import { usePageSave } from "./own-page-context";
import { showRow } from "./page-edits";
import { type MarkedRow } from "./use-refused-rows";

/** Shows or hides one thing of theirs. It changes as it's pressed. */
export function useShowRow({
  id,
  marked,
  section,
  typed,
}: {
  id: string;
  marked?: MarkedRow;
  section: PageSection;
  /** What the fields around the switch say, when there are any. */
  typed?: readonly (string | null)[];
}) {
  const { save } = usePageSave();

  return (isShown: boolean) => {
    marked?.onStart();

    save({
      action: () => setPageVisibilityAction({ id, isShown, section }),
      edit: showRow({ id, isShown, section }),
      onRefused: marked?.onRefused,
      rows: marked?.rows,
      typed,
    });
  };
}
