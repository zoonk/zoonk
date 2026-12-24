import { readWords } from "@/lib/laws";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { LOCALE_LABELS } from "@zoonk/utils/locale";
import { ScaleIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useEvery } from "./use-rule-words";

type Fact = { name: string; value: string | null };

/** The languages it has to be offered in, "theirs" being each person's own. */
function useLanguages({ offeredIn }: LawCard): string | null {
  const t = useExtracted();
  const format = useFormatter();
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
            : LOCALE_LABELS[language],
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
  const every = useEvery();
  const languages = useLanguages(card);
  const [text, ...others] = card.texts;
  const isoDate = text?.readOn ?? "";

  const facts: Fact[] = [
    {
      name: t({ description: "Who has to take a training a law asks for.", message: "Who" }),
      value: readWords(card.who.people, locale),
    },
    {
      name: t({ description: "How often people take a training a law asks for.", message: "When" }),
      value: isCompanysChoice
        ? t({
            description: "How often a training comes around, where a law leaves it to the company.",
            message: "As often as you decide",
          })
        : every(everyMonths),
    },
    { name: t("Languages"), value: languages },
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
      <div className="flex flex-col items-start gap-2 text-sm font-medium">
        <a className="soft-link" href={text?.url} rel="noreferrer" target="_blank">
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
            className="soft-link text-muted-foreground"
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
    <div className="grid gap-9 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-14">
      <div className="flex min-w-0 flex-col gap-9">{children}</div>
      {aside}
    </div>
  );
}
