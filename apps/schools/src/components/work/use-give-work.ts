"use client";

import { getClassWorkPath } from "@/lib/school-paths";
import { takeBackWork } from "@/lib/work/take-back-work";
import { type giveWork } from "@zoonk/core/schools/work/give-work";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { type z } from "zod";
import { giveWorkAction } from "./work-actions";

type Input = z.input<typeof giveWork.input>;

/** Gives it once however often it's pressed, and offers to undo it. */
export function useGiveWork(classId: string): {
  give: (input: Input) => void;
  isGiving: boolean;
  /** What to say when it wasn't given. Undefined for the usual words. */
  problem: { words: string | undefined } | null;
} {
  const t = useExtracted();
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const [problem, setProblem] = useState<{ words: string | undefined } | null>(null);
  const [isGiving, startGiving] = useTransition();
  const sent = useRef<{ key: string; words: string } | null>(null);

  const wordsOf = (reason: string | null) =>
    new Map([
      ["dayPassed", t("That day has passed. Pick another.")],
      ["nobody", t("Someone you picked isn’t in the class anymore")],
      ["tooOldForThem", t("This is for older students")],
      ["yearClosed", t("This year is closed")],
    ]).get(reason ?? "");

  const takeBack = async (assignmentId: string) => {
    const isBack = await takeBackWork(assignmentId);

    if (isBack === false) {
      showErrorToast(t("Someone has opened it already"));
    } else if (isBack === null) {
      failed();
    } else {
      router.refresh();
    }
  };

  const give = (input: Input) => {
    // Sent again after a lost answer, it's the same work.
    const said = JSON.stringify(input);
    const key = sent.current?.words === said ? sent.current.key : crypto.randomUUID();
    sent.current = { key, words: said };

    startGiving(async () => {
      setProblem(null);
      const { data } = await safeAsync(() => giveWorkAction(key, input));

      if (data?.status !== "ready") {
        setProblem({ words: wordsOf(data?.reason ?? null) });
        return;
      }

      const { assignmentId } = data;

      showSuccessToast(t("Given"), {
        label: t("Undo"),
        onClick: () => void takeBack(assignmentId),
      });

      router.push(getClassWorkPath(classId));
    });
  };

  return { give, isGiving, problem };
}
