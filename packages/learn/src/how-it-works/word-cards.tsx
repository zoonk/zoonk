import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { LOOSE_CARD } from "./drawing-parts";

/** A language course's first words, in the learner's own language. */
export function useFirstWords(): string[] {
  const t = useExtracted();

  return [
    t({ description: "One of a language course's first words.", message: "apple" }),
    t({ description: "One of a language course's first words.", message: "boy" }),
    t({ description: "One of a language course's first words.", message: "cat" }),
    t({ description: "One of a language course's first words.", message: "milk" }),
    t({ description: "One of a language course's first words.", message: "bread" }),
    t({ description: "One of a language course's first words.", message: "girl" }),
  ];
}

const CARD_TILTS = [-4, 3, 2, -3, -2, 5] as const;

/** Words on cards with nothing to do with each other, the way many language courses begin. */
export function WordCards() {
  const words = useFirstWords();

  return (
    <div className="grid grid-cols-2 gap-[0.9em]">
      {words.map((word, index) => (
        <span
          className={cn(
            LOOSE_CARD,
            "grid h-[5em] w-[8.4em] place-items-center rounded-[1em] text-[1em]",
          )}
          key={word}
          style={{ rotate: `${CARD_TILTS[index] ?? 0}deg` }}
        >
          <span className="text-[1.35em] font-semibold tracking-tight">{word}</span>
        </span>
      ))}
    </div>
  );
}

export const WORD_PILL = "flex h-[3.2em] items-center rounded-full px-[1.4em]";
export const WORD = "text-[1.3em] font-semibold tracking-tight";

/** How much of each of ten words is left by the week's end. */
const LEFT = [1, 0.78, 0.56, 0.38, 0.22, 0.12, 0, 0, 0, 0] as const;

/** The same words a few days on: each fainter than the last, then only the place where one was. */
export function FadingWords() {
  const words = useFirstWords();

  return (
    <div className="flex w-[19em] flex-wrap justify-center gap-[0.75em]">
      {LEFT.map((left, index) =>
        left > 0 ? (
          <span className={cn(LOOSE_CARD, WORD_PILL)} key={words[index]} style={{ opacity: left }}>
            <span className={WORD}>{words[index]}</span>
          </span>
        ) : (
          <span
            className="border-foreground/12 h-[3.2em] w-[4em] rounded-full border-[0.12em] border-dashed"
            key={`gone-${String(index)}`}
          />
        ),
      )}
    </div>
  );
}
