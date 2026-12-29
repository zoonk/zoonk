import { type AlphabetLessonInputs } from "@zoonk/ai/tasks/language/alphabet-lesson";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { type MultipleChoiceStepContent } from "../../steps/contract/language-exercises";

const MAX_WORDS_TO_READ = 4;
const MAX_WRONG_WORDS = 2;

type ReadingWord = AlphabetLessonInputs["words"][number];

/**
 * The chapter's words the learner can now read, each alone and with no romanization, to choose what
 * it says. The other choices are words they say too, so only reading the signs tells them apart.
 */
export function buildReadingWordChecks({
  reads,
  words,
}: Pick<AlphabetLessonInputs, "reads" | "words">): MultipleChoiceStepContent[] {
  const known = uniqueBy(words, ({ translation }) => translation.toLowerCase());

  return uniqueBy(known, ({ word }) => word)
    .filter(({ word }) => reads.includes(word))
    .slice(0, MAX_WORDS_TO_READ)
    .flatMap((read, index) => {
      const others = known.filter(({ word }) => word !== read.word);
      const start = others.length > 0 ? index % others.length : 0;
      const wrong = [...others.slice(start), ...others.slice(0, start)].slice(0, MAX_WRONG_WORDS);

      return wrong.length > 0
        ? [
            {
              context: read.word,
              options: [read, ...wrong].map((option: ReadingWord, position) => ({
                feedback: read.romanization ? `${read.word} (${read.romanization})` : read.word,
                id: String(position),
                isCorrect: position === 0,
                ...(option.romanization ? { romanization: option.romanization } : {}),
                text: option.translation,
              })),
            },
          ]
        : [];
    });
}
