"use client";

import { type NextLevelOffer } from "@zoonk/core/goals/next-level-offer-contract";
import { useExtracted } from "next-intl";
import { StageKicker, StageLabel, StageObject, StageTitle } from "../../_components/stage";
import { type LineStop, StopsLine } from "../../_components/stops-line";
import { RelatedCourses } from "../../stages/related-courses";

type RelatedOffer = Extract<NextLevelOffer, { kind: "related" }>;

/** An offer the learner takes with one press: a course's next level, or a language's higher aim. */
export type NextLevel = Exclude<NextLevelOffer, RelatedOffer>;

export type NextCourse = RelatedOffer["courses"][number];

const FINISHED: readonly LineStop[] = [
  { kind: "lesson", state: "done" },
  { kind: "lesson", state: "done" },
  { kind: "flag", state: "done" },
];

const PATH_ON: readonly LineStop[] = [...FINISHED, { kind: "lesson", state: "next" }];

/** The path to the finish flag, running on to a new first stop where there's a level to go on to. */
function FinishLine({ arrives, goesOn }: { arrives: boolean; goesOn: boolean }) {
  const t = useExtracted();

  return (
    <StageObject>
      <StopsLine
        arrives={arrives}
        label={
          goesOn
            ? t({
                description:
                  "Read aloud for a drawn path: the learner finished their plan, and the path goes on from there.",
                message: "Plan finished, more ahead",
              })
            : t({
                description: "Read aloud for a drawn path that ends on the finish flag.",
                message: "Plan finished",
              })
        }
        onward={goesOn}
        stops={goesOn ? PATH_ON : FINISHED}
      />
    </StageObject>
  );
}

/** The chip over a finished goal's offer to go on, on its story screen, on Learn and on All stages. */
export function useNextLevelChip(): string {
  const t = useExtracted();

  return t({
    description: "A chip over the next level a learner can go on to after finishing a plan.",
    message: "Next level",
  });
}

/** Under the "Next level" chip: the goal's own name, or a language's higher aim. */
export function useNextLevelTitle() {
  const t = useExtracted();

  return (offer: NextLevel): string =>
    offer.kind === "level"
      ? offer.title
      : t({
          description:
            "Offers a learner who finished a language plan the next level up. {level} is a language level such as B2.",
          message: "Aim for {level}",
          values: { level: offer.to },
        });
}

/**
 * A finished goal's way on, for a `Stage` with `align="start"`: the path running from the finish
 * flag to a new first stop, and what the next level is, or the related courses where there is none.
 */
export function NextLevelScreen({
  arrives = false,
  courseHref,
  offer,
  titleLevel,
}: {
  arrives?: boolean;
  courseHref: (course: NextCourse) => string;
  offer: NextLevelOffer;
  titleLevel?: "h1" | "h2";
}) {
  const t = useExtracted();
  const title = useNextLevelTitle();
  const chip = useNextLevelChip();

  if (offer.kind === "related") {
    return (
      <>
        <FinishLine arrives={arrives} goesOn={false} />
        <StageTitle as={titleLevel}>{t("Related courses")}</StageTitle>
        <div className="row-start-5 mt-4">
          <RelatedCourses courseHref={courseHref} offer={offer} />
        </div>
      </>
    );
  }

  return (
    <>
      <FinishLine arrives={arrives} goesOn />
      <StageKicker>{chip}</StageKicker>
      <StageTitle as={titleLevel}>{title(offer)}</StageTitle>
      {offer.kind === "level" && offer.field ? (
        <div className="row-start-5 mt-4">
          <RelatedCourses courseHref={courseHref} offer={offer} />
        </div>
      ) : (
        <StageLabel>
          {t({
            description:
              "Under the offer of a plan's next level: it goes on from the plan just finished.",
            message: "Starts where you finished.",
          })}
        </StageLabel>
      )}
    </>
  );
}
