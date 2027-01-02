import { type Loaded, type RoomBoard, type Shown } from "./board";

type Said = Pick<
  RoomBoard,
  "answer" | "at" | "beat" | "goal" | "length" | "question" | "race" | "screen" | "step"
>;

export const EMPTY = {
  answer: null,
  beat: 0,
  goal: null,
  question: null,
  race: null,
  screen: null,
  step: null,
};

/** What changes on the wall. A count or an answer is about the question that's there. */
export function changeBoard({
  loaded,
  shown,
  was,
}: {
  loaded: Loaded;
  shown: Exclude<Shown, { kind: "nothing" | "step" }>;
  was: RoomBoard | null;
}): Said | null {
  switch (shown.kind) {
    case "answer":
      return was && { ...was, answer: shown.answer, race: shown.race };
    case "count":
      return was;
    case "finish":
      return { at: 0, length: 1, ...was, ...EMPTY, race: shown.race };
    case "question": {
      const { at, length, race } = shown;

      return loaded && "question" in loaded
        ? { ...EMPTY, at, length, question: loaded.question, race }
        : null;
    }
    case "screen":
      return loaded && "lesson" in loaded
        ? { ...EMPTY, at: shown.at, beat: shown.beat, length: loaded.length, screen: loaded.lesson }
        : null;
    default:
      return shown satisfies never;
  }
}
