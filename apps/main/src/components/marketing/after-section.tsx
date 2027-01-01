import { type FeatureSlug, getFeatureHref } from "@/lib/public/marketing-pages";
import { AskCard } from "@zoonk/learn/how-it-works/ask-card";
import {
  FadingPaper,
  MissedPaper,
  NightPaper,
  WeekAwayPaper,
} from "@zoonk/learn/how-it-works/papers";
import { RoadCard } from "@zoonk/learn/how-it-works/place-picture";
import { ReturnsCard } from "@zoonk/learn/how-it-works/returns-picture";
import { LessonsCard } from "@zoonk/learn/how-it-works/start-picture";
import { WordReturns } from "@zoonk/learn/how-it-works/words-picture";
import { PaperSheet, PosterWall } from "@zoonk/ui/components/poster";
import { Field, Headline, type Tone, em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { ArtImage, DrawnCard, Piece, Poster } from "./poster-art";
import { getUsualWords } from "./usual-words";

const AFTER_TITLE_ID = "after-title";

/** Our screens run past a card's foot; a drawn card ends before it. */
const HEIGHT = { drawn: 580, screen: 640 };

/** Fewer names than this would leave most of the drawn lessons without one. */
const ENOUGH_LESSONS = 3;

type AfterPoster = {
  feature: FeatureSlug;
  /** How it usually goes, on paper, under what we do instead. */
  scene: ReactNode;
  title: ReactNode;
  tone: Exclude<Tone, "paper">;
};

/** Our own screens, for a page that is about no subject in particular. */
const SCREENS = {
  ask: <Piece at={[92, 348, 276, -3]} layer={3} name="tutorMolecule" phone={[86, 292, 244, -3]} />,
  place: <Piece at={[96, 322, 272, 3]} layer={3} name="planPath" phone={[90, 268, 240, 3]} />,
  returns: <Piece at={[96, 300, 272, 3]} layer={3} name="notebook" phone={[90, 244, 240, 3]} />,
};

/** A course's page shows only what is true of the course: its lessons by name, and drawings with no subject. */
function getDrawings(course: { lessons: readonly string[]; speaks: boolean }): typeof SCREENS {
  return {
    ask: (
      <DrawnCard at={[64, 392, 300, -3]} layer={3} phone={[56, 330, 270, -3]}>
        <AskCard tutor={<ArtImage art={{ cast: "zu-kind" }} />} />
      </DrawnCard>
    ),
    place: (
      <DrawnCard at={[64, 372, 300, 3]} layer={3} phone={[56, 312, 270, 3]}>
        {course.lessons.length < ENOUGH_LESSONS ? (
          <div className="pt-[1.7em] pb-[1.4em]">
            <RoadCard buddy={<ArtImage art={{ cast: "zu-happy" }} />} />
          </div>
        ) : (
          <LessonsCard here={1} lessons={course.lessons} />
        )}
      </DrawnCard>
    ),
    returns: course.speaks ? (
      <DrawnCard at={[64, 382, 300, 3]} layer={3} phone={[56, 322, 270, 3]}>
        <WordReturns className="p-[1em]" />
      </DrawnCard>
    ) : (
      <DrawnCard at={[64, 382, 300, 3]} layer={3} phone={[56, 322, 270, 3]}>
        <ReturnsCard />
      </DrawnCard>
    ),
  };
}

/**
 * What a plan does once the lesson is over, which nobody sees on a first visit: each card lays what
 * we do on how it usually goes.
 */
export async function AfterSection({
  course,
}: {
  /** The course the page is for: what its first lessons are called, and whether it teaches a language. */
  course?: { lessons: readonly string[]; speaks: boolean };
}) {
  const [t, usual] = await Promise.all([getExtracted("marketing"), getUsualWords()]);
  const cards = course ? getDrawings(course) : SCREENS;

  const posters: AfterPoster[] = [
    {
      feature: course?.speaks ? "spaced-review" : "mistake-review",
      scene: (
        <>
          <PaperSheet at={[-30, 262, 270, -7]} phone={[-20, 220, 230, -7]}>
            {course?.speaks ? <FadingPaper /> : <MissedPaper />}
          </PaperSheet>
          {cards.returns}
        </>
      ),
      title: course?.speaks ? usual.words : usual.mistakes,
      tone: "violet",
    },
    {
      feature: "personal-tutor",
      scene: (
        <>
          <PaperSheet at={[-30, 268, 270, 6]} phone={[-20, 224, 230, 6]}>
            <NightPaper />
          </PaperSheet>
          {cards.ask}
        </>
      ),
      title: usual.ask,
      tone: "mint",
    },
    {
      feature: "study-plan",
      scene: (
        <>
          <PaperSheet at={[-30, 262, 270, -6]} phone={[-20, 220, 230, -6]}>
            <WeekAwayPaper />
          </PaperSheet>
          {cards.place}
        </>
      ),
      title: usual.place,
      tone: "sky",
    },
  ];

  return (
    <Field aria-labelledby={AFTER_TITLE_ID} tone="paper">
      <div className="st-wrap st-room">
        <Headline className="st-wall-title" id={AFTER_TITLE_ID}>
          {t.rich({
            description:
              "Over what happens on the days after a lesson: mistakes come back, a tutor answers, nothing piled up while the learner was away. <em> marks the part on its own line.",
            message: "And after <em>the lesson?</em>",
            values: { em },
          })}
        </Headline>
        <PosterWall>
          {posters.map(({ feature, scene, title, tone }) => (
            <Poster
              height={course ? HEIGHT.drawn : HEIGHT.screen}
              href={getFeatureHref(feature)}
              key={feature}
              room={[230, 200]}
              span={4}
              title={title}
              tone={tone}
              width={387}
            >
              {scene}
            </Poster>
          ))}
        </PosterWall>
      </div>
    </Field>
  );
}
