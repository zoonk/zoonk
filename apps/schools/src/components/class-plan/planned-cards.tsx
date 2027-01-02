"use client";

import { showNearDay } from "@/lib/school-clock";
import { getPlanPath } from "@/lib/school-paths";
import { type PlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { PictureCards } from "@zoonk/learn/_components/picture-card";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Door } from "../look/doors";
import { getKindPicture } from "../look/kind-stickers";

type Planned = Pick<PlanList["coming"][number], "picture" | "title"> & {
  plan: { day: string; id: string };
};

/** Classes that are planned, by what they're on, each with its day. */
export function PlannedCards({
  lineOf,
  plans,
  today,
}: {
  /** What goes before the day, such as whose class it is. */
  lineOf?: Readonly<Record<string, string>>;
  plans: readonly Planned[];
  today: string;
}) {
  const locale = useAppLocale();

  return (
    <PictureCards>
      {plans.map(({ picture, plan: { day, id }, title }) => (
        <Door
          key={id}
          open={{ href: getPlanPath(id) }}
          picture={picture ?? getKindPicture("plan")}
          title={title}
        >
          <span className="first-letter:uppercase">
            {[lineOf?.[id], showNearDay({ day, locale, today })].filter(Boolean).join(", ")}
          </span>
        </Door>
      ))}
    </PictureCards>
  );
}
