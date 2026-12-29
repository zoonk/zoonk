import { definitionNamesWord } from "@zoonk/ai/tasks/language/language-lesson-rules";
import { type ExerciseKind } from "../../player/contracts/exercise-content";
import { type ExerciseResources, readsItself } from "../../player/contracts/prepare-lesson-data";

type ExerciseText = {
  kind: ExerciseKind;
  /** The lesson is in the learner's own language (see `isSameLanguage`). */
  sameLanguage: boolean;
  sentence: ExerciseResources["lessonSentences"][number] | null;
  word: ExerciseResources["lessonWords"][number] | null;
};

/** Whether a screen would show what it asks for, so it can't be played. */
export function showsOwnAnswer({ kind, sameLanguage, sentence, word }: ExerciseText): boolean {
  const namesItself = word
    ? definitionNamesWord({ definition: word.translation, word: word.word })
    : false;

  const showsItself = sentence ? readsItself(sentence) : false;

  switch (kind) {
    case "vocabulary":
      return sameLanguage && namesItself;
    case "translation":
      return namesItself;
    case "reading":
      return showsItself;
    case "listening":
      return showsItself && !sentence?.audioUrl;
    case "alphabet":
    case "fillBlank":
    case "matchColumns":
    case "reply":
    case "multipleChoice":
      return false;
    default:
      return false;
  }
}
