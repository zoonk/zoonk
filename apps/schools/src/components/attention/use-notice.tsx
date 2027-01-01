"use client";

import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { NoticeSheet } from "./notice-sheet";
import { PrintNotice } from "./print-notice";
import { type AbsenceNotice, openNoticeAction } from "./talk-actions";

/** The letter the law asks for about a student's absences: what it says the school did, and then paper. */
export function useNotice() {
  const t = useExtracted();
  const [notice, setNotice] = useState<AbsenceNotice | null>(null);
  const [toPick, setToPick] = useState<AbsenceNotice | null>(null);

  /** Each opening is written down, so it's read on a press and never with the page. */
  const openNotice = async (personId: string, onOpened: () => void) => {
    const { data } = await safeAsync(() => openNoticeAction(personId));

    if (!data) {
      showErrorToast(t("The notice didn’t open. Try again."));
      return;
    }

    onOpened();

    if (data.done.steps.length > 0) {
      setToPick(data);
    } else {
      setNotice(data);
    }
  };

  return {
    notice: (
      <>
        {toPick && (
          <NoticeSheet
            notice={toPick}
            onClose={() => setToPick(null)}
            onPrint={(steps) => {
              setToPick(null);
              setNotice({ ...toPick, done: { ...toPick.done, steps } });
            }}
          />
        )}
        {notice && <PrintNotice notice={notice} onDone={() => setNotice(null)} />}
      </>
    ),
    openNotice,
  };
}
