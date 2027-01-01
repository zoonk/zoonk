import { type FeatureSlug, getFeatureHref } from "@/lib/public/marketing-pages";
import { AskCard } from "@zoonk/learn/how-it-works/ask-card";
import { MissedQuestion } from "@zoonk/learn/how-it-works/missed-question";
import { RoadCard } from "@zoonk/learn/how-it-works/place-picture";
import { ReturnsCard } from "@zoonk/learn/how-it-works/returns-picture";
import { LessonsCard } from "@zoonk/learn/how-it-works/start-picture";
import { FadingWords } from "@zoonk/learn/how-it-works/word-cards";
import { WordReturnsCard } from "@zoonk/learn/how-it-works/words-picture";
import { Drawing, PosterWall } from "@zoonk/ui/components/poster";
import { Field, Headline, type Tone, em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { ArtImage, Cast, DrawnCard, Piece, Poster } from "./poster-art";
import { getUsualWords } from "./usual-words";

const AFTER_TITLE_ID = "after-title";

/** Our screens run past a card's foot; a drawn card ends before it. */
const HEIGHT = { drawn: 600, screen: 680 };

/** Where the first piece under the words lies, so longer words push the picture down instead of under it. */
const ROOM = [196, 158] as const;

/** Fewer names than this would leave most of the drawn lessons without one. */
const ENOUGH_LESSONS = 3;

type Scenes = Record<"ask" | "place" | "returns", ReactNode>;

type AfterPoster = {
  feature: FeatureSlug;
  scene: ReactNode;
  title: ReactNode;
  tone: Exclude<Tone, "paper">;
};

const TUTOR = <Cast at={[150, 196, 250, 7]} name="zu-kind" phone={[166, 158, 190, 7]} />;

/** Our own screens, for a page that is about no subject in particular. */
const SCREENS: Scenes = {
  ask: (
    <>
      {TUTOR}
      <Piece at={[28, 372, 318, -3]} layer={3} name="tutorMolecule" phone={[24, 300, 280, -3]} />
    </>
  ),
  place: (
    <>
      <Piece at={[28, 262, 318, 3]} name="planPath" phone={[20, 226, 270, 3]} />
      <Cast at={[200, 492, 206, 6]} layer={3} name="zu-happy" phone={[222, 346, 140, 6]} />
    </>
  ),
  returns: (
    <>
      <Drawing at={[22, 196, 300, -6]} phone={[18, 160, 262, -6]}>
        <MissedQuestion />
      </Drawing>
      <Piece at={[74, 320, 290, 3]} layer={3} name="notebook" phone={[72, 270, 256, 3]} />
    </>
  ),
};

/** A course's page shows only what is true of the course: its lessons by name, and drawings with no subject. */
function getDrawings(course: { lessons: readonly string[]; speaks: boolean }): Scenes {
  return {
    ask: (
      <>
        {TUTOR}
        <DrawnCard at={[30, 378, 326, -3]} layer={3} phone={[30, 302, 298, -3]}>
          <AskCard tutor={<ArtImage art={{ cast: "zu-kind" }} />} />
        </DrawnCard>
      </>
    ),
    place:
      course.lessons.length < ENOUGH_LESSONS ? (
        <DrawnCard at={[30, 300, 326, 3]} phone={[30, 232, 298, 3]}>
          <RoadCard buddy={<ArtImage art={{ cast: "zu-happy" }} />} />
        </DrawnCard>
      ) : (
        <>
          <DrawnCard at={[30, 262, 326, 3]} phone={[20, 212, 290, 3]}>
            <LessonsCard here={1} lessons={course.lessons} />
          </DrawnCard>
          <Cast at={[206, 414, 184, 6]} layer={3} name="zu-happy" phone={[216, 352, 140, 6]} />
        </>
      ),
    returns: (
      <>
        <Drawing at={[20, 200, 306, -6]} phone={[16, 168, 270, -6]}>
          {course.speaks ? <FadingWords /> : <MissedQuestion />}
        </Drawing>
        <DrawnCard at={[56, 356, 306, 3]} layer={3} phone={[56, 296, 276, 3]}>
          {course.speaks ? <WordReturnsCard /> : <ReturnsCard />}
        </DrawnCard>
      </>
    ),
  };
}

/** What a plan does once the lesson is over, which nobody sees on a first visit. */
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
      scene: cards.returns,
      title: course?.speaks ? usual.words : usual.mistakes,
      tone: "violet",
    },
    { feature: "personal-tutor", scene: cards.ask, title: usual.ask, tone: "mint" },
    { feature: "study-plan", scene: cards.place, title: usual.place, tone: "sky" },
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
              room={ROOM}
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
