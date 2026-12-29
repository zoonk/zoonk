"use client";

import { useState } from "react";

/** What a sheet needs to know of itself. */
export type SheetState = {
  isOpen: boolean;
  /** Closed without sending: what was typed is there when it opens again. */
  onClose: () => void;
  /** What was typed is live, so the sheet starts over. */
  onDone: () => void;
};

/**
 * The sheets someone opened on a page, each about one thing. A press outside or Escape is easy to
 * do by accident, so a sheet stays mounted once it closes and keeps its words until they're sent or
 * the page is left.
 */
export function useSheets<Subject extends object>() {
  const [kept, setKept] = useState<readonly { key: string; subject: Subject }[]>([]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const onClose = () => setOpenKey(null);

  return {
    open: (subject: Subject) => {
      const key = JSON.stringify(subject);
      setOpenKey(key);

      setKept((current) =>
        current.some((sheet) => sheet.key === key) ? current : [...current, { key, subject }],
      );
    },
    sheets: kept.map(({ key, subject }) => ({
      key,
      state: {
        isOpen: key === openKey,
        onClose,
        onDone: () => {
          onClose();
          setKept((current) => current.filter((sheet) => sheet.key !== key));
        },
      } satisfies SheetState,
      subject,
    })),
  };
}
