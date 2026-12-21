import { type FeatureSlug, getFeatureHref } from "@/lib/public/marketing-pages";
import { type Tone } from "@/lib/public/tones";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import {
  getFeatureGroupNames,
  getFeatureNames,
  getToolGroupName,
  getToolNames,
} from "./marketing-names";
import { Cast, Piece, Poster, PosterWall } from "./poster";
import { Headline } from "./poster-field";
import { MapPiece } from "./poster-map";

/** A poster's width at 1440 for each span of the wall's twelve columns. */
const SPAN_WIDTH = { 12: 1200, 4: 387, 5: 488, 7: 692, 8: 793 } as const;

type WallSpan = keyof typeof SPAN_WIDTH;

/** One feature on the wall: its name, its line and the product at work. */
function WallPoster({
  children,
  height = 460,
  name,
  slug,
  span,
  tone,
}: {
  children: ReactNode;
  height?: number;
  name: { line: string; name: string; short?: string };
  slug: FeatureSlug;
  span: WallSpan;
  tone: Exclude<Tone, "paper">;
}) {
  return (
    <Poster
      height={height}
      href={getFeatureHref(slug)}
      note={name.short ?? name.line}
      size="goal"
      span={span}
      title={name.name}
      tone={tone}
      width={SPAN_WIDTH[span]}
    >
      {children}
    </Poster>
  );
}

/** A group's one word, its line, and a poster for each of its features. */
function WallGroup({
  children,
  id,
  line,
  word,
}: {
  children: ReactNode;
  id: string;
  line: string;
  word: string;
}) {
  return (
    <section aria-labelledby={id} className="st-wrap st-feature-wall">
      <div className="st-group-head">
        <Headline id={id}>{word}</Headline>
        <p>{line}</p>
      </div>
      <PosterWall>{children}</PosterWall>
    </section>
  );
}

export async function PlanGroup() {
  const [t, names, groups] = await Promise.all([
    getExtracted("marketing"),
    getFeatureNames(),
    getFeatureGroupNames(),
  ]);

  return (
    <WallGroup id="plan" line={t("Know what to study today.")} word={groups.plan}>
      <WallPoster name={names["study-plan"]} slug="study-plan" span={7} tone="blue">
        <Cast at={[170, 260, 210, -4]} layer={1} name="zu-happy" phone={null} />
        <Piece
          alt={t("Today’s lessons in an exam prep plan.")}
          at={[350, 46, 310, 3]}
          name="planExam"
          phone={[30, 160, 290, 2]}
        />
      </WallPoster>
      <WallPoster name={names["skip-what-you-know"]} slug="skip-what-you-know" span={5} tone="sky">
        <Piece
          alt={t("A level result, and the lessons it lets you skip.")}
          at={[104, 165, 280, -3]}
          name="level"
          phone={[25, 170, 300, -3]}
        />
      </WallPoster>
      <WallPoster name={names["your-own-material"]} slug="your-own-material" span={5} tone="violet">
        <Piece
          alt={t("What we understood from a file you attached.")}
          at={[90, 160, 310, 3]}
          name="understoodBiology"
          phone={[25, 160, 300, 3]}
        />
      </WallPoster>
      <WallPoster name={names["study-reminders"]} slug="study-reminders" span={7} tone="sky">
        <Piece
          alt={t("An email reminder set for the time you picked.")}
          at={[270, 170, 390, -3]}
          name="reminders"
          phone={[20, 190, 310, -3]}
        />
        <Cast at={[90, 220, 200, -6]} layer={3} name="zu-sleepy" phone={[90, 310, 170, -4]} />
      </WallPoster>
    </WallGroup>
  );
}

export async function LearnGroup() {
  const [t, names, groups] = await Promise.all([
    getExtracted("marketing"),
    getFeatureNames(),
    getFeatureGroupNames(),
  ]);

  return (
    <WallGroup id="learn" line={t("Lessons you’ll actually finish.")} word={groups.learn}>
      <WallPoster name={names["short-lessons"]} slug="short-lessons" span={7} tone="peach">
        <Piece at={[40, 250, 270, -6]} name="keys" phone={null} />
        <Piece
          alt={t("A lesson on the layers of Earth, with names to place on a diagram.")}
          at={[360, 40, 300, 2]}
          name="earth"
          phone={[30, 160, 290, 2]}
        />
      </WallPoster>
      <WallPoster name={names["personal-tutor"]} slug="personal-tutor" span={5} tone="mint">
        <Cast at={[310, 170, 190, 8]} name="zu-kind" phone={[200, 110, 150, 8]} />
        <Piece
          alt={t("The personal tutor answering a question about the exercise on screen.")}
          at={[36, 190, 320]}
          layer={3}
          name="tutorMolecule"
          phone={[12, 220, 290]}
        />
      </WallPoster>
      <WallPoster name={names["mind-maps"]} slug="mind-maps" span={4} tone="sky">
        <MapPiece
          alt={t("A mind map of how small an atom is, a whole lesson on one page.")}
          at={[46, 160, 295, -4]}
          id="atom"
          phone={[25, 165, 300, -4]}
        />
      </WallPoster>
      <WallPoster name={names["mistake-review"]} slug="mistake-review" span={4} tone="violet">
        <Piece
          alt={t("The mistakes notebook, with the questions you fixed.")}
          at={[48, 170, 290, 3]}
          name="notebook"
          phone={[30, 170, 290, 3]}
        />
      </WallPoster>
      <WallPoster name={names["spaced-review"]} slug="spaced-review" span={4} tone="peach">
        <Piece
          alt={t("A review question from an earlier lesson.")}
          at={[48, 175, 290, -3]}
          name="lessonReview"
          phone={[30, 175, 290, -3]}
        />
      </WallPoster>
    </WallGroup>
  );
}

export async function PracticeGroup() {
  const [t, names, groups] = await Promise.all([
    getExtracted("marketing"),
    getFeatureNames(),
    getFeatureGroupNames(),
  ]);

  return (
    <WallGroup
      id="practice"
      line={t("See if you’re ready before it counts.")}
      word={groups.practice}
    >
      <WallPoster height={540} name={names["mock-exams"]} slug="mock-exams" span={5} tone="blue">
        <Piece
          alt={t("A question in a timed mock exam, with its clock at the top.")}
          at={[88, 165, 310, -3]}
          name="mock"
          phone={[30, 165, 290, -3]}
        />
      </WallPoster>
      <WallPoster
        height={540}
        name={names["conversation-practice"]}
        slug="conversation-practice"
        span={7}
        tone="mint"
      >
        <Cast at={[100, 240, 240, -5]} layer={1} name="zu-wow" phone={null} />
        <Piece
          alt={t("A practice call in progress: both sides of the conversation so far.")}
          at={[350, 60, 310, 2]}
          name="call"
          phone={[25, 190, 300, 2]}
        />
      </WallPoster>
      <WallPoster height={480} name={names.challenges} slug="challenges" span={8} tone="violet">
        <Piece
          alt={t("A challenge question against the Trickster.")}
          at={[70, 165, 270, -5]}
          name="duel"
          phone={[10, 165, 240, -5]}
        />
        <Cast at={[380, 50, 380, 4]} layer={3} name="trickster-sly" phone={[100, 220, 250, 4]} />
      </WallPoster>
      <WallPoster
        height={480}
        name={names["writing-feedback"]}
        slug="writing-feedback"
        span={4}
        tone="peach"
      >
        <Piece
          alt={t("A passage from an essay and a suggestion for how to back up the argument.")}
          at={[38, 185, 310, 3]}
          name="writingResult"
          phone={[25, 190, 300, 3]}
        />
      </WallPoster>
      <WallPoster height={360} name={names.certificates} slug="certificates" span={12} tone="sky">
        <Cast at={[430, 140, 210, -4]} layer={4} name="zu-proud" phone={[95, 350, 160, -3]} />
        <Piece
          alt={t("A certificate of completion with the learner’s name.")}
          at={[620, 25, 440, 3]}
          name="certificatePhysics"
          phone={[10, 170, 330, -3]}
        />
      </WallPoster>
    </WallGroup>
  );
}

/** The tools by the names people search for, each a page with a box to use right away. */
export async function ToolsGroup() {
  const [t, tools, word] = await Promise.all([
    getExtracted("marketing"),
    getToolNames(),
    getToolGroupName(),
  ]);

  return (
    <WallGroup id="tools" line={t("Try one thing right now. No account needed.")} word={word}>
      <WallPoster name={tools["mind-maps"]} slug="mind-maps" span={4} tone="peach">
        <MapPiece
          alt={t("A mind map of percent change, drawn on one page.")}
          at={[46, 160, 295, 4]}
          id="percent"
          phone={[25, 165, 300, 4]}
        />
      </WallPoster>
      <WallPoster name={tools["short-lessons"]} slug="short-lessons" span={4} tone="mint">
        <Piece
          alt={t("A question explained step by step, as a short lesson.")}
          at={[48, 165, 290, -3]}
          name="lessonWorked"
          phone={[30, 165, 290, -3]}
        />
      </WallPoster>
      <WallPoster name={tools["study-plan"]} slug="study-plan" span={4} tone="blue">
        <Piece
          alt={t("The first lessons of a plan to become a data analyst.")}
          at={[48, 165, 290, 3]}
          name="planCareer"
          phone={[30, 165, 290, 3]}
        />
      </WallPoster>
    </WallGroup>
  );
}
