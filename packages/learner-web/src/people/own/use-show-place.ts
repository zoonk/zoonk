"use client";

import { savePageDetailsAction } from "./own-page-actions";
import { usePageSave } from "./own-page-context";

/** Shows or hides their city, which stays theirs either way. */
export function useShowPlace(typed?: readonly (string | null)[]) {
  const { save } = usePageSave();

  return (showsPlace: boolean) =>
    save({
      action: () => savePageDetailsAction({ showsPlace }),
      edit: (page) => ({ ...page, showsPlace }),
      typed,
    });
}
