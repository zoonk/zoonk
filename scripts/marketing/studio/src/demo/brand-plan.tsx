"use client";

import { StageList, StageListEnd, StageListPlace } from "@zoonk/learn/stages/stage-list";
import { type StageRow, findHere, listStagePlaces } from "@zoonk/learn/stages/stage-rows";
import { useExtracted } from "next-intl";
import { PlanFrame } from "./brand-frame";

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
      <StageList>
        {listStagePlaces({ here: findHere(stages), stages }).map((place, index) => (
          <StageListPlace
            hrefFor={() => null}
            isFirst={index === 0}
            key={place.stage.id}
            place={place}
            showSubject={false}
          />
        ))}
        <StageListEnd isReached={false}>
          <span className="text-sm font-medium">{t("Developer Support Engineer")}</span>
        </StageListEnd>
      </StageList>
    </PlanFrame>
  );
}
