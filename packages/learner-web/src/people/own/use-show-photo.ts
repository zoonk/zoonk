"use client";

import { savePageDetailsAction } from "./own-page-actions";
import { usePageSave } from "./own-page-context";

/** Shows or hides their photo, which stays theirs either way. */
export function useShowPhoto() {
  const { save } = usePageSave();

  return (showsPhoto: boolean) =>
    save({
      action: () => savePageDetailsAction({ showsPhoto }),
      edit: (page) => ({ ...page, photoState: showsPhoto ? "shown" : "hidden" }),
    });
}
