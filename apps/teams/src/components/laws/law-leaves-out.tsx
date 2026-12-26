import { readWords } from "@/lib/read-words";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type LawRules } from "@zoonk/core/requirements/rules";
import { holdsFor } from "@zoonk/core/requirements/where";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

/** Whom a law doesn't ask, with its own words beside ours, so a company can hold them against itself. */
export function LawLeavesOut({
  card: { texts, who },
  textIds,
}: {
  card: LawCard;
  /** Of the card's texts, those of the law's own place. */
  textIds: readonly string[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  const shown = (who.leavesOut ?? []).flatMap(({ from, quote, words }) => {
    const sources = from.filter(({ text }) => textIds.includes(text));
    return sources.length > 0 ? [{ from: sources, quote, words }] : [];
  });

  return (
    shown.length > 0 && (
      <section className="flex flex-col gap-3 text-sm">
        <h2 className="font-semibold">
          {t({
            description: "Over the companies and people a law on training doesn't ask anything of.",
            message: "Not for",
          })}
        </h2>
        {shown.map(({ from, quote, words }) => (
          <div className="flex flex-col gap-1" key={words.en}>
            <p>{readWords(words, locale)}</p>
            {from.map(({ article, text }) => (
              <blockquote
                className="border-border text-muted-foreground border-s-2 ps-3"
                key={`${text}:${article}`}
              >
                {quote ?? texts.find(({ id }) => id === text)?.articles?.[article]}
              </blockquote>
            ))}
          </div>
        ))}
      </section>
    )
  );
}

/** On a law's public page: whom it leaves out, and whom a law does order it of when most aren't. */
export function LawWhomMore({ card, rules }: { card: LawCard; rules: LawRules }) {
  const t = useExtracted();
  const locale = useAppLocale();

  const ordered = (card.orderedFor ?? []).filter(
    (clause) => holdsFor(clause, { place: rules.place }) !== "no",
  );

  return (
    <>
      <div className="teams-law-out">
        <LawLeavesOut card={card} textIds={rules.texts} />
      </div>
      {ordered.length > 0 && (
        <>
          <p className="teams-law-yours">
            {t({
              description:
                "Over a list of the companies a law obliges, on a page about a training most companies aren't obliged to give.",
              message: "A law does order it for some",
            })}
          </p>
          <ul className="teams-law-asks">
            {ordered.map(({ words }) => (
              <li key={words.en}>{readWords(words, locale)}</li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
