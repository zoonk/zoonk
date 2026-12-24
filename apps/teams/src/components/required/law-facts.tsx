import { SIDE_COLUMN_CLASS } from "@/components/side-column";
import { readWords } from "@/lib/laws";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { listLawTexts } from "@zoonk/core/requirements/requirements";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { ScaleIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useLanguageName } from "./record-words";
import { useLawOften } from "./use-rule-words";

type Fact = { name: string; value: string | null };

/** The languages it has to be offered in, "theirs" being each person's own. */
function useLanguages({ offeredIn }: LawCard): string | null {
  const t = useExtracted();
  const format = useFormatter();
  const nameOf = useLanguageName();
  const languages = [...new Set(offeredIn.flatMap((clause) => clause.languages))];

  return languages.length === 0
    ? null
    : format.list(
        languages.map((language) =>
          language === "personsOwn"
            ? t({
                description:
                  "In a list of the languages a training is given in, as in “English and theirs”: each person's own language.",
                message: "theirs",
              })
            : nameOf(language),
        ),
      );
}

/** A law in a few lines, with the day we read it and the text itself one tap away. */
export function LawFacts({
  answerers,
  card,
  everyMonths,
  isCompanysChoice = false,
  keepYears = null,
}: {
  /** Who answers questions about it, once the company said. */
  answerers?: readonly string[];
  card: LawCard;
  everyMonths: number | null;
  isCompanysChoice?: boolean;
  keepYears?: number | null;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const format = useFormatter();
  const often = useLawOften();
  const languages = useLanguages(card);
  const [text, ...others] = listLawTexts(card);
  const isoDate = text?.readOn ?? "";

  const facts: Fact[] = [
    {
      name: t({
        description: "[for-whom] Who has to take a training a law asks for.",
        message: "Who",
      }),
      value: readWords(card.who.people, locale),
    },
    {
      name: t({
        description: "How often people take a training a law asks for.",
        message: "How often",
      }),
      value: often({ everyMonths, isCompanysChoice }),
    },
    {
      name: t({
        description: "[language-list] Beside the languages a law asks a training to be in.",
        id: "languageList",
        message: "Languages",
      }),
      value: languages,
    },
    {
      name: t({
        description: "For how long a law wants the record of a training kept.",
        message: "Kept",
      }),
      value:
        keepYears === null
          ? null
          : t("{count, plural, one {# year} other {# years}}", { count: keepYears }),
    },
    {
      name: t({
        description: "Label over the people who answer questions about a course.",
        message: "Questions go to",
      }),
      value: answerers?.length ? format.list(answerers, { type: "disjunction" }) : null,
    },
    {
      name: t({
        description: "The day we last read a law's official text.",
        message: "We read it on",
      }),
      value: formatIsoDate({ isoDate, locale, today: isoDate, year: "always" }),
    },
  ];

  return (
    <aside className="bg-muted flex h-fit flex-col gap-5 rounded-2xl p-6">
      <h2 className="flex items-center gap-2.5 font-semibold">
        <ScaleIcon aria-hidden="true" className="size-5 shrink-0" />
        {text?.name}
      </h2>
      <dl className="flex flex-col gap-3.5 text-sm">
        {facts.map(
          ({ name, value }) =>
            value && (
              <div className="flex justify-between gap-6" key={name}>
                <dt className="text-muted-foreground shrink-0">{name}</dt>
                <dd className="text-end font-medium first-letter:uppercase">{value}</dd>
              </div>
            ),
        )}
      </dl>
      <div className="-my-3 flex flex-col items-start text-sm font-medium sm:-my-2">
        <a className="soft-link py-3 sm:py-2" href={text?.url} rel="noreferrer" target="_blank">
          {card.basis === "law"
            ? t({
                description: "Opens a law's official text, on the government's site.",
                message: "Read the law",
              })
            : t({
                description: "Opens an official text that isn't a law, on its author's site.",
                message: "Read the official text",
              })}
        </a>
        {others.map(({ id, name, url }) => (
          <a
            className="soft-link text-muted-foreground py-3 sm:py-2"
            href={url}
            key={id}
            rel="noreferrer"
            target="_blank"
          >
            {name}
          </a>
        ))}
      </div>
    </aside>
  );
}

/** What a page about one law shows, with the law itself beside it on a computer. */
export function LawColumns({
  aside,
  children,
}: {
  aside: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className={SIDE_COLUMN_CLASS}>
      <div className="flex min-w-0 flex-col gap-7">{children}</div>
      {aside}
    </div>
  );
}
