"use client";

import { getClassYearPath } from "@/lib/library-paths";
import { type PlanSubject, getItemPath, getNewPlanPath, getPlanPath } from "@/lib/school-paths";
import { type PlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { PictureCards } from "@zoonk/learn/_components/picture-card";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type ShelfUnit, TopicUnits } from "../library/topic-units";
import { Door } from "../look/doors";
import { getSubjectPicture } from "../look/kind-stickers";

type Year = PlanList["year"][number];

/** How much of a year's topics a class was taught. */
export function YearCount({ year: { units } }: { year: Pick<Year, "units"> }) {
  const t = useExtracted();
  const all = units.flatMap(({ items }) => items);

  return t({
    description: "How much of a year's topics a class was taught, such as “4 of 31 taught”.",
    message: "{taught, number} of {of, number} taught",
    values: { of: all.length, taught: all.filter(({ isTaught }) => isTaught).length },
  });
}

/** The way to the whole year, from what's planned next. */
export function YearCard({
  at,
  classId,
  year,
}: {
  at: PlanSubject;
  classId: string;
  year: Pick<Year, "units">;
}) {
  const t = useExtracted();

  return (
    <PictureCards>
      <Door kind="plan" open={{ href: getClassYearPath(classId, at) }} title={t("This year")}>
        <YearCount year={year} />
      </Door>
    </PictureCards>
  );
}

/**
 * A subject's year in one class: every topic its curriculum asks, from the unit the class is on. What came before is a
 * press away.
 */
export function ClassYear({
  hasLessons,
  languages,
  year: { track, units },
}: {
  /** A school with none of our lessons has nothing to wait for, so nothing is a drawing. */
  hasLessons: boolean;
  /** The school's. */
  languages: readonly string[];
  year: Year;
}) {
  const t = useExtracted();
  const [isWhole, setIsWhole] = useState(false);
  const { classSubjectId: subjectId, isOneOfSeveral, subjectKey } = track;

  const shelves = units.map(({ items, name }): ShelfUnit => ({
    name,
    topics: items.map(({ code, id, isTaught, isWritten, picture, sessionId, title }) => {
      const at = { gradeKey: isOneOfSeveral ? track.gradeKey : null, itemId: id, subjectId };
      const topic = hasLessons ? getItemPath(at) : getNewPlanPath(at);

      return {
        code,
        href: sessionId ? getPlanPath(sessionId) : topic,
        id,
        isTaught,
        // One with a plan is as ready here as among what's planned.
        isWritten: isWritten || sessionId !== null || !hasLessons,
        picture: picture ?? getSubjectPicture({ languages, subjectKey }),
        title,
      };
    }),
  }));

  const now = Math.max(
    0,
    shelves.findIndex(({ topics }) => topics.some(({ isTaught }) => !isTaught)),
  );

  return (
    <>
      {now > 0 && !isWhole && (
        <Button className="self-start" onClick={() => setIsWhole(true)} variant="outline">
          {t({
            description: "[button] Shows the units of a year a class had.",
            message: "What came before",
          })}
        </Button>
      )}
      <TopicUnits units={isWhole ? shelves : shelves.slice(now)} />
    </>
  );
}
