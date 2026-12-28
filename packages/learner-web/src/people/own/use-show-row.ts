"use client";

import { type PageSection } from "@zoonk/core/people/profile/inputs";
import { setPageVisibilityAction } from "./own-page-actions";
import { usePageSave } from "./own-page-context";
import { showRow } from "./page-edits";

/** Shows or hides one thing of theirs. It changes as it's pressed. */
export function useShowRow({ id, section }: { id: string; section: PageSection }) {
  const { save } = usePageSave();

  return (isShown: boolean) =>
    save({
      action: () => setPageVisibilityAction({ id, isShown, section }),
      edit: showRow({ id, isShown, section }),
    });
}
