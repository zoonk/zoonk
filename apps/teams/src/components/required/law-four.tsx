import { useClaims } from "@/components/laws/claim-words";
import { pickClauses } from "@/components/laws/law-rules";
import { readWords } from "@/lib/read-words";
import { getReadyLawPath } from "@/lib/required-paths";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type LawRules, findLawText } from "@zoonk/core/requirements/rules";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { formatIsoDate } from "@zoonk/utils/date-format";
import {
  ArchiveIcon,
  ArrowUpRightIcon,
  ClockIcon,
  type LucideIcon,
  RepeatIcon,
  ScaleIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

type Fact = { icon: LucideIcon; name: string; text: string | undefined };
type Kept = LawCard["proof"]["keepFor"][number];

function getYears(clause: Kept): number {
  return clause.kind === "says" ? clause.years : 0;
}

/** What it says of most people. Where a law doesn't say, there's no line here, and its own page tells so. */
function useFacts({ card, rules }: { card: LawCard; rules: LawRules }): Fact[] {
  const t = useExtracted();
  const locale = useAppLocale();
  const claims = useClaims(card, rules.place);
  const [rule] = rules.groups;
  const group = card.groups.find(({ id }) => id === rule?.id);

  const said = <One extends { kind: string }>(claim: readonly One[], places: readonly number[]) =>
    pickClauses(claim, places).filter(({ kind }) => kind === "says");

  // The longest covers the others.
  const [longest] = said(card.proof.keepFor, rules.keepFor).toSorted(
    (a, b) => getYears(b) - getYears(a),
  );

  const kept = longest
    ? claims.keepFor([longest])
    : claims.keeps(said(card.proof.keeps, rules.keeps));

  return [
    {
      icon: UsersIcon,
      name: t({
        description: "Read aloud before whom a law asks a training of.",
        message: "Who takes it",
      }),
      text: group && readWords(group.who, locale),
    },
    {
      icon: RepeatIcon,
      name: t({
        description: "How often people take a training a law asks for.",
        message: "How often",
      }),
      text: group && rule && claims.again(said(group.again, rule.again))[0]?.text,
    },
    {
      icon: ClockIcon,
      name: t({
        description: "By which day somebody has to take a training a law asks for.",
        message: "By when",
      }),
      text: group && rule && claims.first(said(group.first, rule.first))[0]?.text,
    },
    {
      icon: ArchiveIcon,
      name: t({
        description: "Over the papers and records a law wants a company to keep of a training.",
        message: "What to keep",
      }),
      text: kept[0]?.text,
    },
  ];
}

const LINK_CLASS = "soft-link flex min-h-11 items-center gap-1.5 text-sm font-medium";

export function LawFour({
  card,
  company,
  rules,
  runs,
}: {
  card: LawCard;
  company: string;
  rules: LawRules;
  /** The law's own page is for whoever runs training. A team's lead opens the official text. */
  runs: boolean;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const facts = useFacts({ card, rules });
  const text = findLawText(card, rules);

  const read =
    card.basis === "law"
      ? t({
          description: "Opens everything a law says of a training, or its official text.",
          message: "Read the law",
        })
      : t({
          description: "Opens an official text that isn't a law, on its author's site.",
          message: "Read the official text",
        });

  return (
    <aside className="bg-muted/70 flex h-fit flex-col gap-4 rounded-xl p-6">
      <h2 className="flex items-start gap-3 font-semibold">
        <ScaleIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <span className="long-words min-w-0 wrap-anywhere">{text?.name}</span>
      </h2>
      <dl className="flex flex-col gap-3.5 text-sm">
        {facts.map(
          ({ icon: Icon, name, text: words }) =>
            words && (
              <div className="flex items-start gap-3" key={name}>
                <dt className="text-muted-foreground flex w-5 shrink-0 justify-center pt-0.5">
                  <Icon aria-hidden="true" className="size-4" />
                  <span className="sr-only">{name}</span>
                </dt>
                <dd className="long-words line-clamp-2 min-w-0 wrap-anywhere first-letter:uppercase">
                  {words}
                </dd>
              </div>
            ),
        )}
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-x-4 border-t pt-2">
        {runs ? (
          <LearnLink className={LINK_CLASS} href={getReadyLawPath(company, card.id)}>
            {read}
          </LearnLink>
        ) : (
          <a className={LINK_CLASS} href={text?.url} rel="noreferrer" target="_blank">
            {read}
            <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
          </a>
        )}
        {text && (
          <span className="text-muted-foreground font-mono text-xs">
            {t({
              description:
                "In small letters beside “Read the law”: the day Zoonk last read it. {day} is a date, such as Dec 23.",
              message: "read {day}",
              values: { day: formatIsoDate({ isoDate: text.readOn, locale, today: text.readOn }) },
            })}
          </span>
        )}
      </div>
    </aside>
  );
}
