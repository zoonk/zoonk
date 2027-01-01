import { type Situations } from "@/components/courses/course-practice";
import { type SignableDocument } from "@/components/courses/course-signing";
import { type SeenTraining } from "@/components/courses/seen-training";
import { type WritingCost } from "@/components/courses/writing-price";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { useExtracted } from "next-intl";
import { isOnItsWay } from "../is-on-its-way";
import { AddPart } from "./add-part";
import { LessonCards } from "./lesson-cards";
import { type ToSettle } from "./list-to-settle";
import { SettleNext } from "./settle-next";

/** What a person has to settle, then the lessons as people will get them. */
export function DraftBody({
  company,
  cost,
  items,
  signable,
  situations,
  toWrite,
  training,
}: {
  company: string;
  cost: WritingCost;
  items: readonly ToSettle[];
  signable: readonly SignableDocument[];
  situations: Situations;
  toWrite: number | null;
  training: SeenTraining;
}) {
  const t = useExtracted();
  const { editions, id: trainingId, stage, test } = training;
  const [first] = editions;

  const hasLessons = (first?.lessons.length ?? 0) > 0;

  const isGoing =
    stage === "writing" ||
    first?.isGoing === true ||
    first?.lessons.some((lesson) => isOnItsWay(lesson)) === true ||
    (test !== null && isOnItsWay(test));

  return (
    <>
      <SettleNext
        company={company}
        cost={cost}
        items={items}
        toWrite={toWrite}
        trainingId={trainingId}
      />
      <PageSection>
        <PageSectionTitle>
          {isGoing || !hasLessons
            ? t({
                description: "Title of a page with the lessons of a course.",
                message: "Lessons",
              })
            : t({
                description:
                  "Over the lessons of a new course, for whoever says yes to it: each opens as people will get it.",
                message: "Read it like they will",
              })}
        </PageSectionTitle>
        <LessonCards
          add={
            !isGoing &&
            items.length === 0 && (
              <AddPart
                company={company}
                cost={cost}
                signable={signable}
                situations={situations}
                training={training}
              />
            )
          }
          company={company}
          training={training}
        />
      </PageSection>
      {isGoing && (
        <>
          <p className="sr-only" role="status">
            {t("Getting ready…")}
          </p>
          <RefreshUntilReady again={t("Check again")} />
        </>
      )}
    </>
  );
}
