"use client";

import { type StageRow } from "@zoonk/learn/stages/stage-rows";
import { useExtracted } from "next-intl";
import { PlanFrame } from "./brand-frame";
import { DemoPlanPath } from "./demo-plan-path";

const LESSONS = 3;

/** A person's plan for a job, as All stages draws it: its stages down one line to the job. */
export function JobPlan() {
  const t = useExtracted("brandDemo");

  const titles = [
    t("How app subscriptions work"),
    t("What your product does"),
    t("Find out why a purchase failed"),
    t("Answer an upset developer"),
    t("Practice interview"),
  ];

  const stages = titles.map((title, index): StageRow => {
    const number = index + 1;

    return {
      closer: null,
      id: number,
      lastNumber: number,
      lessonsDone: Math.max(0, LESSONS - index * 2),
      lessonsTotal: LESSONS,
      number,
      picture: null,
      state: (["done", "current"] as const)[index] ?? "todo",
      subject: null,
      title,
    };
  });

  return (
    <PlanFrame>
      <DemoPlanPath stages={stages}>
        <span className="text-sm font-medium">{t("Developer Support Engineer")}</span>
      </DemoPlanPath>
    </PlanFrame>
  );
}
