import { type InstrumentFamily, type LessonWords, type MethodWords } from "../contract";
import { type LessonKey } from "../method/lesson-keys";

type SharedWords = Omit<LessonWords, "body" | "newThing" | "prompt"> &
  Partial<Pick<LessonWords, "body" | "newThing">>;

/** One language's words as they are written: a lesson once, and only what a family says otherwise. */
export type LanguageWords = Omit<MethodWords, "lessons"> & {
  families: Readonly<
    Record<
      InstrumentFamily,
      { lessons: Partial<Record<LessonKey, Partial<LessonWords>>>; prompt: string }
    >
  >;
  lessons: Readonly<Record<LessonKey, SharedWords>>;
};
