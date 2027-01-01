import { LawLeavesOut } from "@/components/laws/law-leaves-out";
import { LawQuotes } from "@/components/laws/law-quotes";
import { type LawRule, type RuleId, useLawRules } from "@/components/laws/law-rules";
import { useLawPlaceName } from "@/components/laws/law-words";
import { HeadLine, ThingHead } from "@/components/look/thing-head";
import { readWords } from "@/lib/read-words";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { listLawTexts } from "@zoonk/core/requirements/requirements";
import { type LawRules, findLawText } from "@zoonk/core/requirements/rules";
import { type seeLaw } from "@zoonk/core/teams/required/see-law";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { buttonVariants } from "@zoonk/ui/components/button";
import { formatIsoDate } from "@zoonk/utils/date-format";
import {
  ArchiveIcon,
  ArrowUpRightIcon,
  AwardIcon,
  CalendarIcon,
  ClockIcon,
  GavelIcon,
  HistoryIcon,
  HourglassIcon,
  ListTodoIcon,
  type LucideIcon,
  MonitorIcon,
  RepeatIcon,
  UsersIcon,
  ZapIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { type z } from "zod";

const ICONS: Record<RuleId, LucideIcon> = {
  again: RepeatIcon,
  before: ListTodoIcon,
  cost: GavelIcon,
  first: ClockIcon,
  holds: AwardIcon,
  keepFor: HistoryIcon,
  keeps: ArchiveIcon,
  lasts: HourglassIcon,
  online: MonitorIcon,
  starts: ZapIcon,
};

function Fact({
  children,
  icon: Icon,
  name,
}: {
  children: React.ReactNode;
  icon: LucideIcon;
  name: string;
}) {
  return (
    <div className="relative flex flex-col gap-1 py-4 ps-9 not-first:border-t">
      <dt className="font-semibold">
        <Icon
          aria-hidden="true"
          className="text-muted-foreground absolute inset-s-0 top-4.5 size-5"
        />
        {name}
      </dt>
      {children}
    </div>
  );
}

const SAID_CLASS =
  "text-muted-foreground long-words leading-relaxed text-pretty wrap-anywhere first-letter:uppercase";

function RuleFact({ rule: { id, name, told } }: { rule: LawRule }) {
  return (
    <Fact icon={ICONS[id]} name={name}>
      {told.map(({ condition, text }, index) => (
        <dd className={SAID_CLASS} key={`${condition}${text}`}>
          {condition && condition !== told[index - 1]?.condition && (
            <span className="text-foreground block font-medium">{condition}</span>
          )}
          <span className="block first-letter:uppercase">{text}</span>
        </dd>
      ))}
    </Fact>
  );
}

/** From a training it's the law itself. On the way to adding one it's what they'd add. */
export function LawHead({
  card,
  name,
  picture,
  rules,
  trainingId,
}: Pick<z.output<typeof seeLaw.output>, "name" | "picture" | "rules" | "trainingId"> & {
  card: LawCard;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const nameOf = useLawPlaceName();
  const text = findLawText(card, rules);

  return (
    <ThingHead
      picture={trainingId ? getSticker("law book") : picture}
      title={trainingId && text ? text.name : readWords(name, locale)}
    >
      {text && (
        <HeadLine>
          {t({
            description:
              "Under a law's name: the place it's of, and the day Zoonk last read its official text. {place} is such as New York and {day} a whole date.",
            message: "{place}. We read it on {day}.",
            values: {
              day: formatIsoDate({
                isoDate: text.readOn,
                locale,
                role: "sentence",
                today: text.readOn,
                year: "always",
              }),
              place: nameOf(rules.place),
            },
          })}
        </HeadLine>
      )}
    </ThingHead>
  );
}

/** Everything a law says of its training, to be read. */
export function LawFactList({
  card,
  rules,
  whom,
}: {
  card: LawCard;
  rules: LawRules;
  /** In the company's place, whom it's for as a whole. */
  whom: LawCard["name"];
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { all, groups } = useLawRules({ card, rules });

  return (
    <dl className="flex flex-col">
      {groups.map(({ id, place, rows, who }, index) => (
        <Fragment key={id}>
          <Fact
            icon={UsersIcon}
            name={t({
              description: "Read aloud before whom a law asks a training of.",
              message: "Who takes it",
            })}
          >
            {index === 0 && <dd className={SAID_CLASS}>{readWords(whom, locale)}</dd>}
            {groups.length > 1 && (
              <dd className={SAID_CLASS}>{[who, place].filter(Boolean).join(". ")}</dd>
            )}
          </Fact>
          {rows.map((rule) => (
            <RuleFact key={rule.id} rule={rule} />
          ))}
        </Fragment>
      ))}
      {all.map((rule) => (
        <RuleFact key={rule.id} rule={rule} />
      ))}
    </dl>
  );
}

/** The official texts, the main one first. */
export function LawTexts({ card, rules }: { card: LawCard; rules: LawRules }) {
  return (
    <div className="flex flex-wrap gap-2">
      {listLawTexts(card)
        .filter(({ id }) => rules.texts.includes(id))
        .map(({ id, name, url }) => (
          <a
            className={buttonVariants({
              className: "h-auto max-w-full whitespace-normal",
              variant: "outline",
            })}
            href={url}
            key={id}
            rel="noreferrer"
            target="_blank"
          >
            {name}
            <ArrowUpRightIcon aria-hidden="true" data-icon="inline-end" />
          </a>
        ))}
    </div>
  );
}

/** Whom it leaves out, what's coming, its own words, and what of it we haven't read. */
export function LawMore({ card, rules }: { card: LawCard; rules: LawRules }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { notRead } = useLawRules({ card, rules });

  return (
    <>
      <LawLeavesOut card={card} place={rules.place} />
      {card.coming?.map(({ words }) => (
        <p className="flex gap-3 text-sm" key={words.en}>
          <CalendarIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
          {readWords(words, locale)}
        </p>
      ))}
      <LawQuotes card={card} texts={rules.texts} />
      {notRead && (
        <p className="text-muted-foreground max-w-prose text-sm">
          {t({
            description:
              "Under what a law asks. {list} are parts of it we haven't read, such as “how long it takes and what happens without it”.",
            message: "We haven’t read yet: {list}.",
            values: { list: notRead },
          })}
        </p>
      )}
    </>
  );
}
