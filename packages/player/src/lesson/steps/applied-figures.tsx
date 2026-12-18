"use client";

import { type TeachingChangeAnswerView } from "@zoonk/core/lesson-questions/teaching-change-contract";
import { type AppliedFigure } from "@zoonk/core/library/presentations/contract";
import { type ReactNode, createContext, useCallback, useState } from "react";

export const AppliedFigures = createContext<AppliedFigure[]>([]);
export const UpdateFigure = createContext<
  ((stepId: string, decision: TeachingChangeAnswerView) => void) | null
>(null);

export function AppliedFiguresProvider({
  children,
  initial,
}: {
  children: ReactNode;
  initial?: AppliedFigure[];
}) {
  const [figures, setFigures] = useState(initial ?? []);

  const update = useCallback((stepId: string, { change, figure }: TeachingChangeAnswerView) => {
    const changeId = change.id;

    if (change.status === "undone") {
      setFigures((saved) => saved.filter((item) => item.changeId !== changeId));
      return;
    }

    if (change.status !== "applied" || !figure?.content || !change.reach.includes("screen")) {
      return;
    }

    const { form, content } = figure;

    if (form === "table" || form === "scene" || form === "workedSteps") {
      return;
    }

    const next = { changeId, explore: content, form, stepId } satisfies AppliedFigure;
    setFigures((saved) => [next, ...saved.filter((item) => item.changeId !== changeId)]);
  }, []);

  return (
    <UpdateFigure value={update}>
      <AppliedFigures value={figures}>{children}</AppliedFigures>
    </UpdateFigure>
  );
}
