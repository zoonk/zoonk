import { type ItemSetView } from "../library/items/item-set-view";
import { type ItemCitation } from "../library/sources/source-citation";
import { type DrillView } from "../mistakes/mistake-drills";
import { type MistakeLessonReplay } from "../mistakes/mistake-replay";
import { type SessionQuestion } from "./_utils/session-items";

export type StudyBlockQuestion = SessionQuestion & {
  /** Blank net-scored statements count as neither right nor wrong. */
  answered: { blank: boolean; isCorrect: boolean } | null;
  capsuleKey: string | null;
  citation: ItemCitation | null;
  drill: DrillView | null;
  mistakeId: string | null;
  /** Reproduced past questions must show their permitted source before answering. */
  quoted: boolean;
  /** The lesson's own screen that takes the question's place in an app that can show it. */
  screen?: MistakeLessonReplay;
  /** Shared stimulus; null for standalone questions. */
  set: ItemSetView | null;
};
