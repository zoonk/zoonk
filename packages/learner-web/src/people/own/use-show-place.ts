"use client";

import { savePageDetailsAction } from "./own-page-actions";
import { usePageSave } from "./own-page-context";
import { type MarkedRow } from "./use-refused-rows";

/** Shows or hides their city, which stays theirs either way. */
export function useShowPlace({
  marked,
  typed,
}: {
  marked?: MarkedRow;
  typed?: readonly (string | null)[];
}) {
  const { save } = usePageSave();

  return (showsPlace: boolean) => {
    marked?.onStart();

    save({
      action: () => savePageDetailsAction({ showsPlace }),
      edit: (page) => ({ ...page, showsPlace }),
      onRefused: marked?.onRefused,
      rows: marked?.rows,
      typed,
    });
  };
}
