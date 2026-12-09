"use client";

import { type NextLevelOffer } from "@zoonk/core/sets/set-contract";
import { useExtracted } from "next-intl";
import { StageKicker, StageLabel, StageObject, StageTitle } from "../../_components/stage";
import { type LineStop, StopsLine } from "../../_components/stops-line";
import { RelatedCourses } from "../../journey/related-courses";

type RelatedOffer = Extract<NextLevelOffer, { kind: "related" }>;

/** An offer the learner takes with one press: a course's next level, or a language's higher aim. */
export type NextLevel = Exclude<NextLevelOffer, RelatedOffer>;

export type NextCourse = RelatedOffer["courses"][number];

const PATH_ON: readonly LineStop[] = [
  { kind: "lesson", state: "done" },
  { kind: "lesson", state: "done" },
  { kind: "flag", state: "done" },
  { kind: "lesson", state: "next" },
];

function PathOn({ arrives }: { arrives: boolean }) {
  const t = useExtracted();

  return (
    <StageObject>
      <StopsLine
        arrives={arrives}
        label={t({
          description:
            "Read aloud for a drawn path: the learner finished their plan, and the path goes on from there.",
          message: "Plan finished, more ahead",
        })}
        onward
        stops={PATH_ON}
      />
    </StageObject>
  );
}

export function useNextLevelTitle() {
  const t = useExtracted();

  return (offer: NextLevel): string =>
    offer.kind === "level"
      ? t({
          description:
            "Offers a finished plan's next level. {title} names what it studies, such as “Living on dividends”.",
          message: "Go deeper into {title}",
          values: { title: offer.title },
        })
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
}: {
  arrives?: boolean;
  courseHref: (course: NextCourse) => string;
  offer: NextLevelOffer;
}) {
  const t = useExtracted();
  const title = useNextLevelTitle();

  if (offer.kind === "related") {
    return (
      <>
        <PathOn arrives={arrives} />
        <StageTitle>{t("Related courses")}</StageTitle>
        <div className="row-start-5 mt-4">
          <RelatedCourses courseHref={courseHref} related={offer.courses} />
        </div>
      </>
    );
  }

  return (
    <>
      <PathOn arrives={arrives} />
      <StageKicker>
        {t({
          description: "A chip over the next level a learner can go on to after finishing a plan.",
          message: "Next level",
        })}
      </StageKicker>
      <StageTitle>{title(offer)}</StageTitle>
      <StageLabel>
        {t({
          description:
            "Under the offer of a plan's next level: it goes on from the plan just finished.",
          message: "Starts where you finished.",
        })}
      </StageLabel>
    </>
  );
}
