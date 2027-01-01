import { type ExamWorth } from "@zoonk/core/exams/exam-worth-contract";
import { type BeatKey } from "./beats";
import { DoPicture } from "./do-picture";
import { OrderPicture } from "./order-picture";
import { PlacePicture } from "./place-picture";
import { ReturnsPicture } from "./returns-picture";
import { SituationsPicture } from "./situations-picture";
import { SpeakPicture } from "./speak-picture";
import { StartPicture } from "./start-picture";
import { WordsPicture } from "./words-picture";

/** What the pictures say of the learner's own goal; each does without what isn't known yet. */
export type StoryFacts = {
  firstLesson: string | null;
  /** An exam's subjects in its notice's order, and what they count. */
  subjects: readonly string[];
  worth: ExamWorth;
};

export function BeatPicture({
  beat,
  buddy,
  facts,
  turned,
}: {
  beat: BeatKey;
  /** The learner's buddy, filling the width it's given. */
  buddy: React.ReactNode;
  facts: StoryFacts;
  /** Shows how it goes here, over the usual way. */
  turned: boolean;
}) {
  switch (beat) {
    case "do":
      return <DoPicture turned={turned} />;
    case "order":
      return <OrderPicture subjects={facts.subjects} turned={turned} worth={facts.worth} />;
    case "place":
      return <PlacePicture buddy={buddy} turned={turned} />;
    case "returns":
      return <ReturnsPicture turned={turned} />;
    case "situations":
      return <SituationsPicture turned={turned} />;
    case "speak":
      return <SpeakPicture turned={turned} />;
    case "start":
      return <StartPicture first={facts.firstLesson} turned={turned} />;
    case "words":
      return <WordsPicture turned={turned} />;
    default:
      return beat satisfies never;
  }
}
