import { normalizeArrangeWord, segmentArrangeWords } from "./arrange-words-answers";

type BankScreen = { kind: string; sentence: { sentence: string; translation: string } | null };

function answerWordsOf({ kind, sentence }: BankScreen): string[] {
  if (!sentence || (kind !== "reading" && kind !== "reply" && kind !== "listening")) {
    return [];
  }

  return segmentArrangeWords({
    kind,
    text: kind === "listening" ? sentence.translation : sentence.sentence,
  });
}

function listsInOrder({ bank, words }: { bank: readonly string[]; words: readonly string[] }) {
  const placed = bank.reduce((next, word) => (word === words[next] ? next + 1 : next), 0);
  return placed === words.length;
}

/**
 * A bank that lists the answer's words in their own order lets a learner answer by tapping left
 * to right, so its answer words trade places among their slots, the same way on every build.
 */
export function hideAnswerOrder<Tile extends { word: string }>({
  bank,
  screen,
}: {
  bank: Tile[];
  screen: BankScreen;
}): Tile[] {
  const words = answerWordsOf(screen).map((word) => normalizeArrangeWord(word));
  const shown = bank.map((tile) => normalizeArrangeWord(tile.word));

  if (new Set(words).size < 2 || !listsInOrder({ bank: shown, words })) {
    return bank;
  }

  const unclaimed = [...words];

  const slots = shown.flatMap((word, index) => {
    const claimed = unclaimed.indexOf(word);
    return claimed === -1 ? [] : [{ index, removed: unclaimed.splice(claimed, 1) }];
  });

  return bank.map((tile, index) => {
    const slot = slots.findIndex((candidate) => candidate.index === index);
    const next = slot === -1 ? undefined : slots[(slot + 1) % slots.length];
    return next ? (bank[next.index] ?? tile) : tile;
  });
}
