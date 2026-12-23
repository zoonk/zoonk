import { readWords } from "@/lib/laws";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { hasLessons } from "@zoonk/core/requirements/requirements";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { useConditionWords } from "./law-words";

type Ask = LawCard["asks"][number];

/** The lessons that teach a line, counted from 1. */
function listLessons(card: LawCard, { id }: Ask): number[] {
  return hasLessons(card)
    ? card.lessons.flatMap(({ covers }, index) => (covers.includes(id) ? [index + 1] : []))
    : [];
}

function Where({ ask, card }: { ask: Ask; card: LawCard }) {
  const t = useExtracted();
  const [first, ...others] = ask.by === "lesson" ? listLessons(card, ask) : [];

  if (ask.by === "person" && hasLessons(card)) {
    return (
      <span>
        {t({
          description: "Beside a part of a training that a person teaches, never a screen.",
          message: "In person",
        })}
      </span>
    );
  }

  return (
    first && (
      <span>
        {others.length === 0
          ? t("Lesson {number}", { number: String(first) })
          : t("Lessons {numbers}", { numbers: [first, ...others].join(", ") })}
      </span>
    )
  );
}

function AskList({ asks, card }: { asks: readonly Ask[]; card: LawCard }) {
  const locale = useAppLocale();
  const words = useConditionWords();

  return (
    <ul className="teams-law-asks">
      {asks.map((ask) => (
        <li key={ask.id}>
          <span>
            {readWords(ask.words, locale)}
            {ask.for && <small>{words(ask.for)}</small>}
          </span>
          <Where ask={ask} card={card} />
        </li>
      ))}
    </ul>
  );
}

/** Each thing a law asks beside the lesson that covers it, then what the company does itself. */
export function LawAsks({ card }: { card: LawCard }) {
  const t = useExtracted();
  const company = card.asks.filter(({ by }) => by === "company");

  return (
    <>
      <AskList asks={card.asks.filter(({ by }) => by !== "company")} card={card} />
      {company.length > 0 && (
        <>
          <p className="teams-law-yours">{t("Your company does these itself")}</p>
          <AskList asks={company} card={card} />
        </>
      )}
    </>
  );
}
