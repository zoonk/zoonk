import { type BuddyExpression } from "@zoonk/ui/components/buddy";
import { type BeatKey } from "./beats";
import { DoPicture } from "./do-picture";
import { type OrderedSubject, OrderPicture } from "./order-picture";
import { PlacePicture } from "./place-picture";
import { ReturnsPicture } from "./returns-picture";
import { SituationsPicture } from "./situations-picture";
import { SpeakPicture } from "./speak-picture";
import { StartPicture } from "./start-picture";
import { WordsPicture } from "./words-picture";
import { AskPicture } from "./ask-picture";

/** What the pictures say of the learner's own goal; each does without what isn't known yet. */
export type StoryFacts = {
  firstLesson: string | null;
  subjects: readonly OrderedSubject[];
};

export function BeatPicture({
  beat,
  buddy,
  className,
  facts,
  turned,
}: {
  beat: BeatKey;
  /** The learner's buddy, filling the width it's given: whole where it stands, a face where it talks. */
  buddy?: (look: { expression: BuddyExpression; view: "body" | "face" }) => React.ReactNode;
  className?: string;
  facts: StoryFacts;
  turned?: boolean;
}) {
  const props = { className, turned };

  switch (beat) {
    case "ask":
      return <AskPicture {...props} buddy={buddy?.({ expression: "kind", view: "face" })} />;
    case "do":
      return <DoPicture {...props} />;
    case "order":
      return <OrderPicture {...props} subjects={facts.subjects} />;
    case "place":
      return <PlacePicture {...props} buddy={buddy?.({ expression: "happy", view: "body" })} />;
    case "returns":
      return <ReturnsPicture {...props} />;
    case "situations":
      return <SituationsPicture {...props} />;
    case "speak":
      return <SpeakPicture {...props} />;
    case "start":
      return <StartPicture {...props} first={facts.firstLesson} />;
    case "words":
      return <WordsPicture {...props} />;
    default:
      return beat satisfies never;
  }
}
