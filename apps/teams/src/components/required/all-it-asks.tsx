import { LawLeavesOut } from "@/components/laws/law-leaves-out";
import { LawQuotes, listQuoted } from "@/components/laws/law-quotes";
import { LawRuleList } from "@/components/laws/law-rule-list";
import { useLawRules } from "@/components/laws/law-rules";
import { useConditionWords } from "@/components/laws/law-words";
import { listLessons } from "@/components/laws/list-lessons";
import { readWords } from "@/lib/read-words";
import { listLeftOut } from "@zoonk/core/requirements/law-views";
import { readWhom } from "@zoonk/core/requirements/laws-here";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { listLawTexts } from "@zoonk/core/requirements/requirements";
import { holdsFor } from "@zoonk/core/requirements/where";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { formatIsoDate } from "@zoonk/utils/date-format";
import {
  ArrowUpRightIcon,
  BookOpenIcon,
  CalendarClockIcon,
  CircleDashedIcon,
  LandmarkIcon,
  ListTodoIcon,
  type LucideIcon,
  PresentationIcon,
  QuoteIcon,
  UserMinusIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type SeenLaw } from "./law-four";

type Ask = LawCard["asks"][number];

function Group({
  children,
  icon: Icon,
  title,
}: {
  children: React.ReactNode;
  icon: LucideIcon;
  title: string;
}) {
  return (
    <Disclosure
      summary={
        <span className="flex items-center gap-3">
          <Icon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
          {title}
        </span>
      }
    >
      <div className="ps-8">{children}</div>
    </Disclosure>
  );
}

function AskList({ asks, card, rules }: Pick<SeenLaw, "card" | "rules"> & { asks: Ask[] }) {
  const locale = useAppLocale();
  const conditionOf = useConditionWords(rules.place);

  return (
    <ul className="flex flex-col gap-3 text-sm">
      {asks.map((ask) => {
        const condition = conditionOf(ask, card);

        return (
          <li key={ask.id}>
            {readWords(ask.words, locale)}
            {condition && <span className="text-muted-foreground block">{condition}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** Each thing it asks under the first lesson that covers it, or in one list where no lesson of ours does. */
function Covered({ askIds: _askIds, asks, course, ...law }: SeenLaw & { asks: Ask[] }) {
  if (!course) {
    return <AskList asks={asks} {...law} />;
  }

  return (
    <ol className="flex flex-col gap-6">
      {course.lessons.map(({ title }, index) => {
        const covered = asks.filter((ask) => listLessons(law.card, ask)[0] === index + 1);

        return (
          covered.length > 0 && (
            <li className="flex flex-col gap-2" key={title}>
              <h3 className="text-sm font-semibold">{title}</h3>
              <AskList asks={covered} {...law} />
            </li>
          )
        );
      })}
    </ol>
  );
}

/** What changed or will, from which day, and what we do about it. */
function News({ card, rules: { place } }: Pick<SeenLaw, "card" | "rules">) {
  const locale = useAppLocale();
  const { changes = [], coming = [] } = card;

  return (
    <ul className="flex flex-col gap-4 text-sm">
      {changes
        .filter((change) => holdsFor(change, { place }) !== "no")
        .map(({ means, weDo, words }) => (
          <li className="flex flex-col gap-1" key={words.en}>
            <p className="font-medium">{readWords(words, locale)}</p>
            <p>{readWords(means, locale)}</p>
            {weDo && <p className="text-muted-foreground">{readWords(weDo, locale)}</p>}
          </li>
        ))}
      {coming
        .filter((change) => holdsFor(change, { place }) !== "no")
        .map(({ words }) => (
          <li key={words.en}>{readWords(words, locale)}</li>
        ))}
    </ul>
  );
}

function Texts({ texts }: { texts: LawCard["texts"] }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const isoDate = texts.map(({ readOn }) => readOn).toSorted()[0] ?? "";

  return (
    <div className="flex flex-col gap-1 text-sm">
      {texts.map(({ id, name, url }) => (
        <a
          className="soft-link flex min-h-11 w-fit items-center gap-1.5 font-medium sm:min-h-9"
          href={url}
          key={id}
          rel="noreferrer"
          target="_blank"
        >
          {name}
          <ArrowUpRightIcon aria-hidden="true" className="size-3.5 shrink-0" />
        </a>
      ))}
      <p className="text-muted-foreground mt-2">
        {t({
          description:
            "Under the links to a law's official texts: the day Zoonk last read them. {day} is a whole date.",
          message: "We read them on {day}.",
          values: {
            day: formatIsoDate({
              isoDate,
              locale,
              role: "sentence",
              today: isoDate,
              year: "always",
            }),
          },
        })}
      </p>
    </div>
  );
}

/** Everything a law says of its training, for whoever checks us: each part folded behind its name. */
export function AllItAsks(law: SeenLaw) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { askIds, card, rules } = law;
  const { place } = rules;
  const { notRead } = useLawRules({ card, rules });

  const asks = card.asks.filter(({ id }) => askIds.includes(id));
  const taught = asks.filter(({ by }) => by === "lesson");
  const inPerson = asks.filter(({ by }) => by === "person");
  const own = asks.filter(({ by }) => by === "company");

  const leftOut = listLeftOut(card, place);
  const texts = listLawTexts(card).filter(({ id }) => rules.texts.includes(id));
  const quoted = listQuoted(card, rules.texts);

  const hasNews = [...(card.changes ?? []), ...(card.coming ?? [])].some(
    (change) => holdsFor(change, { place }) !== "no",
  );

  return (
    <>
      {taught.length > 0 && (
        <Group
          icon={BookOpenIcon}
          title={t({
            description: "Opens what a law wants a training to teach, lesson by lesson.",
            message: "What people learn",
          })}
        >
          <Covered asks={taught} {...law} />
        </Group>
      )}
      {inPerson.length > 0 && (
        <Group
          icon={PresentationIcon}
          title={t({
            description: "Beside a training that a person has to teach, never a screen.",
            message: "Taught in person",
          })}
        >
          <AskList asks={inPerson} card={card} rules={rules} />
        </Group>
      )}
      {own.length > 0 && (
        <Group
          icon={ListTodoIcon}
          title={t({
            description:
              "On the page of a training a law asks for, over what the company itself has to do, such as a poster to hang.",
            message: "Your part",
          })}
        >
          <AskList asks={own} card={card} rules={rules} />
        </Group>
      )}
      <Group
        icon={UsersIcon}
        title={t({
          description:
            "Opens all a law says of who takes a training, by when, how often and what to keep.",
          message: "Who, when and what to keep",
        })}
      >
        <p className="mb-6 text-sm">{readWords(readWhom(card, place), locale)}</p>
        <LawRuleList card={card} rules={rules} />
      </Group>
      {leftOut.length > 0 && (
        <Group
          icon={UserMinusIcon}
          title={t({
            description: "Over the companies and people a law on training doesn't ask anything of.",
            message: "Not for",
          })}
        >
          <LawLeavesOut card={card} leftOut={leftOut} />
        </Group>
      )}
      {hasNews && (
        <Group
          icon={CalendarClockIcon}
          title={t({
            description: "Title of a page about a change in a law.",
            message: "What changes",
          })}
        >
          <News card={card} rules={rules} />
        </Group>
      )}
      <Group
        icon={LandmarkIcon}
        title={t({
          description:
            "Row that opens the official pages, on government sites, that a law's card is from.",
          message: "{count, plural, one {# official page} other {# official pages}}",
          values: { count: texts.length },
        })}
      >
        <Texts texts={texts} />
      </Group>
      {quoted.length > 0 && (
        <Group
          icon={QuoteIcon}
          title={t({
            description:
              "Opens the exact words of a law's articles that what we say of it stands on.",
            message: "In the law’s own words",
          })}
        >
          <LawQuotes texts={quoted} />
        </Group>
      )}
      {notRead && (
        <Group
          icon={CircleDashedIcon}
          title={t({
            description: "Opens the parts of a law on training that Zoonk hasn't read.",
            message: "What we haven’t read",
          })}
        >
          <p className="text-sm first-letter:uppercase">{notRead}</p>
        </Group>
      )}
    </>
  );
}
