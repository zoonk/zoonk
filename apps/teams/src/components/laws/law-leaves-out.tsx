import { readWords } from "@/lib/read-words";
import { type listLeftOut } from "@zoonk/core/requirements/law-views";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";

/** Whom a law doesn't ask, with its own words beside ours, so a company can hold them against itself. */
export function LawLeavesOut({
  card,
  leftOut,
}: {
  card: LawCard;
  leftOut: ReturnType<typeof listLeftOut>;
}) {
  const locale = useAppLocale();

  return (
    <div className="flex flex-col gap-4 text-sm">
      {leftOut.map(({ from, quote, words }) => (
        <div className="flex flex-col gap-1" key={words.en}>
          <p>{readWords(words, locale)}</p>
          {from.map(({ article, text }) => (
            <blockquote
              className="border-border text-muted-foreground border-s-2 ps-3"
              key={`${text}:${article}`}
            >
              {quote ?? card.texts.find(({ id }) => id === text)?.articles?.[article]}
            </blockquote>
          ))}
        </div>
      ))}
    </div>
  );
}
