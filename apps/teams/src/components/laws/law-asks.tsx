import { readWords } from "@/lib/read-words";
import { type LawCard, type Requirement } from "@zoonk/core/requirements/requirement-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { useConditionWords } from "./law-words";
import { listLessons } from "./list-lessons";

type Ask = LawCard["asks"][number];

/** `course` is ours once it's written: only then is a lesson beside what the law asks. */
type OfLaw = { card: LawCard; course: Requirement | null };

function Where({ ask, course }: Pick<OfLaw, "course"> & { ask: Ask }) {
  const t = useExtracted();
  const [first, ...others] = course && ask.by === "lesson" ? listLessons(course, ask) : [];

  if (ask.by === "person" && course) {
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

function AskList({
  asks,
  course,
  groups,
}: Pick<OfLaw, "course"> & { asks: readonly Ask[]; groups: LawCard["groups"] }) {
  const locale = useAppLocale();
  const words = useConditionWords();

  return (
    <ul className="teams-law-asks">
      {asks.map((ask) => (
        <li key={ask.id}>
          <span>
            {readWords(ask.words, locale)}
            {ask.for && <small>{words(ask.for, groups)}</small>}
          </span>
          <Where ask={ask} course={course} />
        </li>
      ))}
    </ul>
  );
}

export function LawAsks({ card, course }: OfLaw) {
  const t = useExtracted();
  const company = card.asks.filter(({ by }) => by === "company");

  return (
    <>
      <AskList
        asks={card.asks.filter(({ by }) => by !== "company")}
        course={course}
        groups={card.groups}
      />
      {company.length > 0 && (
        <>
          <p className="teams-law-yours">{t("Your company does these itself")}</p>
          <AskList asks={company} course={course} groups={card.groups} />
        </>
      )}
    </>
  );
}
