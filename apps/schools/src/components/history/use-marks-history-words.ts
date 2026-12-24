"use client";

import { useExtracted } from "next-intl";

/** What the history calls each change to marks, comments and report cards. */
export function useMarksHistoryWords(): Partial<Record<string, string>> {
  const t = useExtracted();
  const column = t({ description: "[history] A column of marks.", message: "Column of grades" });

  const shared = t({
    description: "[history] A class's results were shared with students and families.",
    message: "Results shared",
  });

  const stopped = t({
    description: "[history] Results stopped from coming out before anyone saw them.",
    message: "Sharing stopped",
  });

  return {
    addMarkColumn: column,
    askForMissing: t("Missing work asked for"),
    changeClosedMark: t({
      description: "[history] A mark changed after its term was closed.",
      message: "Closed grade changed",
    }),
    changeMarkColumn: column,
    closeClassYear: t({
      description: "[history] Who passed the year in one class was written down.",
      message: "Class’s year closed",
    }),
    closeTerm: t("Grades closed"),
    countLateTest: t("Test that came in late counted"),
    decideYear: t({
      description: "[history] Teachers decided together about a student's year.",
      message: "Teachers’ decision",
    }),
    draftComments: t("Comments drafted with AI"),
    endTest: t("Test ended"),
    removeMarkColumn: t({
      description: "[history] A column of marks was taken out.",
      message: "Column removed",
    }),
    saveBroughtResult: t({
      description: "[history] A result a student brought from another school.",
      message: "Result from their last school",
    }),
    saveComment: t({
      description: "[history] What a teacher wrote for a student's report.",
      message: "Report comment",
    }),
    saveMarks: t("Grades changed"),
    shareTerm: shared,
    shareTest: shared,
    shareYear: shared,
    takeBackTerm: stopped,
    takeBackTest: stopped,
    takeBackYear: stopped,
  };
}
