"use client";

import { getItemPath, getNewPlanPath, getPlanPath } from "@/lib/library-paths";
import { type PlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type ShelfUnit, TopicUnits } from "../library/topic-units";
import { getSubjectPicture } from "../look/kind-stickers";

type Year = PlanList["year"][number];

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
  const all = units.flatMap(({ items }) => items);
  const taught = all.filter(({ isTaught }) => isTaught).length;

  const shelves = units.map(({ items, name }): ShelfUnit => ({
    name,
    topics: items.map(({ id, isTaught, isWritten, picture, sessionId, title }) => {
      const at = { gradeKey: isOneOfSeveral ? track.gradeKey : null, itemId: id, subjectId };
      const topic = hasLessons ? getItemPath(at) : getNewPlanPath(at);

      return {
        href: sessionId ? getPlanPath(sessionId) : topic,
        id,
        isTaught,
        isWritten: isWritten || !hasLessons,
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
    <PageSection className="gap-6">
      <PageSectionHeader>
        <PageSectionTitle>{t("This year")}</PageSectionTitle>
        <PageSectionDetail>
          {t({
            description: "How much of a year's topics a class was taught, such as “4 of 31”.",
            message: "{taught, number} of {of, number}",
            values: { of: all.length, taught },
          })}
        </PageSectionDetail>
      </PageSectionHeader>
      {now > 0 && !isWhole && (
        <Button className="self-start" onClick={() => setIsWhole(true)} variant="outline">
          {t({
            description: "[button] Shows the units of a year a class had.",
            message: "What came before",
          })}
        </Button>
      )}
      <TopicUnits units={isWhole ? shelves : shelves.slice(now)} />
    </PageSection>
  );
}
