export type ChangedWords = { after: string; changed: string; before: string };

const characters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** Words keep their trailing space; a script written without spaces (Chinese, Japanese) splits by character. */
function splitUnits({ text, byCharacter }: { byCharacter: boolean; text: string }): string[] {
  return byCharacter
    ? Array.from(characters.segment(text), ({ segment }) => segment)
    : text.split(/(?<=\s)/u);
}

function countShared(one: readonly string[], other: readonly string[]): number {
  let count = 0;

  while (count < one.length && count < other.length && one[count] === other[count]) {
    count += 1;
  }

  return count;
}

/**
 * Where two sentences differ, by whole words: the words they share at the start and at the end
 * stay plain, and what's between is the change, as "live" in "I live here" against "I've lived
 * here". Sentences without a space between words compare by character instead. Each side comes
 * back with its own changed words.
 */
export function getChangedWords({ answer, correct }: { answer: string; correct: string }): {
  answer: ChangedWords;
  correct: ChangedWords;
} {
  const byCharacter = !/\s/u.test(answer) && !/\s/u.test(correct);
  const answerWords = splitUnits({ byCharacter, text: answer });
  const correctWords = splitUnits({ byCharacter, text: correct });
  const head = countShared(answerWords, correctWords);

  const tail = countShared(
    answerWords.slice(head).toReversed(),
    correctWords.slice(head).toReversed(),
  );

  const split = (words: string[]): ChangedWords => ({
    after: words.slice(words.length - tail).join(""),
    before: words.slice(0, head).join(""),
    changed: words.slice(head, words.length - tail).join(""),
  });

  return { answer: split(answerWords), correct: split(correctWords) };
}
