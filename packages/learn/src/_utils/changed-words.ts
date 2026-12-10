export type ChangedPart = { changed: boolean; text: string };

const characters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function isSpace(token: string): boolean {
  return /^\s+$/u.test(token);
}

/** Words and the spaces between them; a script written without spaces (Chinese, Japanese) splits by character. */
function splitTokens({ byCharacter, text }: { byCharacter: boolean; text: string }): string[] {
  if (byCharacter) {
    return Array.from(characters.segment(text), ({ segment }) => segment);
  }

  return text.match(/\s+|\S+/gu) ?? [];
}

/** `common[i][j]` is how many words `one` from `i` and `other` from `j` share in order. */
function countCommon(one: readonly string[], other: readonly string[]): number[][] {
  const common = Array.from({ length: one.length + 1 }, () =>
    Array.from<number>({ length: other.length + 1 }).fill(0),
  );

  for (let i = one.length - 1; i >= 0; i -= 1) {
    for (let j = other.length - 1; j >= 0; j -= 1) {
      const row = common[i] ?? [];
      const next = common[i + 1] ?? [];

      row[j] =
        one[i] === other[j] ? (next[j + 1] ?? 0) + 1 : Math.max(next[j] ?? 0, row[j + 1] ?? 0);
    }
  }

  return common;
}

/**
 * Which words of each sentence fall outside the longest run of words both share in order. On a
 * tie the correct sentence's word counts as the change first, so a word that moved is marked on
 * both lines, as 了 in 我吃饭了 against 我吃了饭.
 */
function markChangedWords(
  answer: readonly string[],
  correct: readonly string[],
): { answer: boolean[]; correct: boolean[] } {
  const common = countCommon(answer, correct);
  const answerChanged = answer.map(() => true);
  const correctChanged = correct.map(() => true);
  let i = 0;
  let j = 0;

  while (i < answer.length && j < correct.length) {
    if (answer[i] === correct[j]) {
      answerChanged[i] = false;
      correctChanged[j] = false;
      i += 1;
      j += 1;
    } else if ((common[i]?.[j + 1] ?? 0) >= (common[i + 1]?.[j] ?? 0)) {
      j += 1;
    } else {
      i += 1;
    }
  }

  return { answer: answerChanged, correct: correctChanged };
}

/**
 * Runs of plain and changed text. A space is changed only between two changed words, so a mark
 * never starts or ends on one.
 */
function toParts(tokens: readonly string[], wordChanged: readonly boolean[]): ChangedPart[] {
  let word = -1;

  const flags = tokens.map((token) => {
    if (isSpace(token)) {
      return Boolean(wordChanged[word] && wordChanged[word + 1]);
    }

    word += 1;
    return wordChanged[word] ?? false;
  });

  const parts: ChangedPart[] = [];

  tokens.forEach((token, index) => {
    const changed = flags[index] ?? false;
    const last = parts.at(-1);

    if (last?.changed === changed) {
      last.text += token;
    } else {
      parts.push({ changed, text: token });
    }
  });

  return parts;
}

/**
 * Where two sentences differ, word by word: the words both share in order stay plain and every
 * other word is marked, so "Ich anrufe dich morgen" against "Ich rufe dich morgen an" marks
 * "anrufe" on one side and "rufe" and "an" on the other. Sentences without a space between words
 * compare by character instead.
 */
export function getChangedWords({ answer, correct }: { answer: string; correct: string }): {
  answer: ChangedPart[];
  correct: ChangedPart[];
} {
  const byCharacter = !/\s/u.test(answer) && !/\s/u.test(correct);
  const answerTokens = splitTokens({ byCharacter, text: answer });
  const correctTokens = splitTokens({ byCharacter, text: correct });

  const changed = markChangedWords(
    answerTokens.filter((token) => !isSpace(token)),
    correctTokens.filter((token) => !isSpace(token)),
  );

  return {
    answer: toParts(answerTokens, changed.answer),
    correct: toParts(correctTokens, changed.correct),
  };
}
