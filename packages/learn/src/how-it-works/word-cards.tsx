import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { LOOSE_CARD } from "./drawing-parts";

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

function Word({ children }: { children: string }) {
  return (
    <span className="font-semibold tracking-tight" style={{ fontSize: "1.3em" }}>
      {children}
    </span>
  );
}

const CARD_TILTS = [-4, 3, 2, -3, -2, 5] as const;

export function WordCards() {
  const words = useFirstWords();

  return (
    <div className="grid grid-cols-2 gap-3.5">
      {words.map((word, index) => (
        <span
          className={cn(LOOSE_CARD, "grid h-20 w-36 place-items-center rounded-2xl")}
          key={word}
          style={{ rotate: `${CARD_TILTS[index] ?? 0}deg` }}
        >
          <Word>{word}</Word>
        </span>
      ))}
    </div>
  );
}

export function WordPill({
  children,
  className,
  style,
}: {
  children: string;
  className: string;
  style?: React.CSSProperties;
}) {
  return (
    <span className={cn("flex h-13 items-center rounded-full px-5", className)} style={style}>
      <Word>{children}</Word>
    </span>
  );
}

/** How much of each of ten words is left by the week's end. */
const LEFT = [1, 0.78, 0.56, 0.38, 0.22, 0.12, 0, 0, 0, 0] as const;

/** The same words a few days on: each fainter than the last, then only the place where one was. */
export function FadingWords() {
  const words = useFirstWords();

  return (
    <div className="flex flex-wrap justify-center gap-3" style={{ width: "19em" }}>
      {LEFT.map((left, index) => {
        const word = words[index];

        return word && left > 0 ? (
          <WordPill className={LOOSE_CARD} key={word} style={{ opacity: left }}>
            {word}
          </WordPill>
        ) : (
          <span
            className="border-muted-foreground/50 h-13 w-16 rounded-full border-2 border-dashed opacity-40"
            key={`gone-${String(index)}`}
          />
        );
      })}
    </div>
  );
}
