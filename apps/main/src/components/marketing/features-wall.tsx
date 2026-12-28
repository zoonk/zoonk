import { PosterWall } from "@zoonk/ui/components/poster";
import { Headline } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import {
  getFeatureGroupNames,
  getFeatureNames,
  getToolGroupName,
  getToolNames,
} from "./marketing-names";
import { Cast, Piece } from "./poster-art";
import { MapPiece } from "./poster-map";
import { WallPoster } from "./wall-poster";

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
      <WallPoster
        name={names["study-plan"]}
        room={[250, 155]}
        slug="study-plan"
        span={7}
        tone="blue"
      >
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
      <WallPoster
        name={names["study-reminders"]}
        room={[160, 180]}
        slug="study-reminders"
        span={7}
        tone="sky"
      >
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
      <WallPoster
        name={names["short-lessons"]}
        room={[240, 155]}
        slug="short-lessons"
        span={7}
        tone="peach"
      >
        <Piece at={[40, 250, 270, -6]} name="keys" phone={null} />
        <Piece
          alt={t("A lesson on the layers of Earth: match each number on the picture to its name.")}
          at={[360, 40, 300, 2]}
          name="earth"
          phone={[30, 160, 290, 2]}
        />
      </WallPoster>
      <WallPoster
        name={names["personal-tutor"]}
        room={[180, 205]}
        slug="personal-tutor"
        span={5}
        tone="mint"
      >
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
      <WallPoster
        height={480}
        name={names["hands-on-practice"]}
        room={[420, 180]}
        slug="hands-on-practice"
        span={12}
        tone="sky"
      >
        <Piece at={[40, 250, 330, -6]} layer={1} name="drawingOffside" phone={null} />
        <Piece
          alt={t("A lesson on sound waves: two waves that cancel out, and why nothing is left.")}
          at={[400, 70, 260, -5]}
          name="lessonWaves"
          phone={[-30, 200, 200, -7]}
        />
        <Piece
          alt={t("A music lesson: change one note on the piano to turn C major into C minor.")}
          at={[640, 46, 290, 2]}
          layer={3}
          name="piano"
          phone={[70, 180, 230, 1]}
        />
        <Piece
          alt={t("A recorded request with the last question underlined and its effect explained.")}
          at={[936, 84, 246, 6]}
          name="lessonSpeech"
          phone={null}
        />
      </WallPoster>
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
        room={[230, 180]}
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
      <WallPoster height={480} name={names.trickster} slug="trickster" span={8} tone="violet">
        <Piece
          alt={t("A question from the Trickster.")}
          at={[70, 165, 270, -5]}
          name="duel"
          phone={[10, 165, 240, -5]}
        />
        <Cast at={[380, 50, 380, 4]} layer={3} name="trickster-sly" phone={[100, 220, 250, 4]} />
      </WallPoster>
      <WallPoster
        height={480}
        name={names["writing-feedback"]}
        room={[175, 180]}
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
      <WallPoster
        height={360}
        name={names.certificates}
        room={[360, 160]}
        slug="certificates"
        span={12}
        tone="sky"
      >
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
