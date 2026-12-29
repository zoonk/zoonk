import { NO_SPACE_SCRIPT, trimPunctuation } from "@zoonk/utils/string";

/** A line as the learner first met it; a card has no `explanation`. */
export type Wording = {
  explanation?: string;
  romanization: string | null;
  text: string;
  translation: string;
};

/**
 * A beginner's Japanese has spaces between its words, and a line can cut a card's word in two:
 * "たなか です" for "たなかです", which leaves a tile nobody taught. It's joined back, with the hyphen
 * that sets an ending apart in its reading ("tanaka-desu").
 */
export function joinCardWords({
  cards,
  line,
}: {
  cards: ReadonlySet<string>;
  line: Wording;
}): Wording {
  const words = line.text.split(" ");
  const readings = line.romanization?.split(" ") ?? [];

  const cut = words.findIndex((word, at) =>
    cards.has(trimPunctuation(word + (words[at + 1] ?? ""))),
  );

  if (cut === -1 || cut === words.length - 1 || !NO_SPACE_SCRIPT.test(line.text)) {
    return line;
  }

  const join = (parts: readonly string[], mark = "") =>
    parts.toSpliced(cut, 2, `${parts[cut]}${mark}${parts[cut + 1]}`).join(" ");

  return joinCardWords({
    cards,
    line: {
      ...line,
      romanization: readings.length === words.length ? join(readings, "-") : line.romanization,
      text: join(words),
    },
  });
}
