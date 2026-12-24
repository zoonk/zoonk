import { useDayWords } from "@/components/given/day";
import { NowCard, NowTitle } from "@/components/given/now-card";
import { StateMark } from "@/components/results/state-mark";
import { getShownPath } from "@/lib/lead-paths";
import { type ShownMonthItem } from "@zoonk/core/teams/path/month-contract";
import { type seeFirstMonth } from "@zoonk/core/teams/path/see-first-month";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { BuddyRow } from "./buddy-row";
import { MonthBars } from "./month-bars";
import { MonthIcon } from "./month-icon";
import { type Presses, RoundTick, SayButtons } from "./round-tick";

type SeenMonth = z.output<typeof seeFirstMonth.output>;

/** With more weeks than this, only the one they're in says its number. */
const NAMED_WEEKS = 5;

function Weeks({ week, weeks }: Pick<SeenMonth, "week" | "weeks">) {
  const t = useExtracted();

  const isAt = (number: number) => {
    if (number === week) {
      return "under";
    }

    return number < week ? "done" : "ahead";
  };

  return (
    <MonthBars
      bars={Array.from({ length: weeks }, (_, index) => index + 1).map((number) => ({
        id: String(number),
        is: isAt(number),
        label:
          weeks <= NAMED_WEEKS || number === week ? t("Week {week}", { week: String(number) }) : "",
      }))}
    />
  );
}

function toState({ doneOn, startedOn }: ShownMonthItem) {
  if (doneOn) {
    return "done";
  }

  return startedOn ? "started" : "notYet";
}

/** The practices and the talks before a question have to be over: nobody answers it from nothing. */
function waitsForMore(item: ShownMonthItem, items: readonly ShownMonthItem[]): boolean {
  return items.some(
    ({ doneOn, dueOn, kind }) =>
      (kind === "meet" || kind === "practice") &&
      !doneOn &&
      dueOn !== null &&
      item.dueOn !== null &&
      dueOn <= item.dueOn,
  );
}

type OfMonth = { company: string; month: SeenMonth };

/** Its day and its hour. A day that went by isn't said. */
function PartWhen({ item: { at, dueOn }, today }: { item: ShownMonthItem; today: Date }) {
  const locale = useAppLocale();
  const dayOf = useDayWords(today);

  return dueOn && dueOn >= today ? (
    <ListRowTrailing>
      {[dayOf(dueOn), at && formatTimeOfDay({ locale, time: at })].filter(Boolean).join(" ")}
    </ListRowTrailing>
  ) : null;
}

/** Something of somebody else's part: when it is, and its press. */
function PartRow({
  by,
  company,
  item,
  month: { items, today },
}: OfMonth & { by: Exclude<Presses, "theirs">; item: ShownMonthItem }) {
  const t = useExtracted();
  const { doneOn, kind, title, who, workId } = item;
  const waits = kind === "say" && !doneOn && waitsForMore(item, items);

  const under =
    by === "leads"
      ? who?.name
      : waits &&
        t({
          description:
            "Under a question about a new person, such as “Ready for calls?”, for whoever answers it.",
          message: "You say it, after the talk",
        });

  return (
    <ListRow className="items-center">
      <ListRowIcon>
        <MonthIcon {...item} />
      </ListRowIcon>
      <ListRowContent className={under ? "py-2.5" : undefined}>
        <ListRowTitle>{title}</ListRowTitle>
        {under && <ListRowDescription>{under}</ListRowDescription>}
      </ListRowContent>
      {!doneOn && <PartWhen item={item} today={today} />}
      {doneOn && <StateMark state="done" />}
      {!doneOn && kind === "say" && !waits && (
        <SayButtons by={by} company={company} workId={workId} />
      )}
      {!doneOn && kind !== "say" && (
        <RoundTick by={by} company={company} title={title} workId={workId} />
      )}
    </ListRow>
  );
}

function Shown({
  company,
  firstName,
  shown: { id, title },
}: {
  company: string;
  firstName: string;
  shown: SeenMonth["shown"][number];
}) {
  const t = useExtracted();

  return (
    <NowCard
      action={
        <LearnLink
          className={buttonVariants({ size: "lg" })}
          href={getShownPath({ company, from: "person", shownId: id })}
        >
          {t({
            description: "[button] Opens a practice conversation somebody chose to show.",
            message: "Read it",
          })}
        </LearnLink>
      }
    >
      <NowTitle>
        {t({
          description:
            "A card on the page of a new person, for whoever leads them. {name} is that person.",
          message: "{name} wants to show you a practice",
          values: { name: firstName },
        })}
      </NowTitle>
      {title && <span className="text-muted-foreground text-sm">{title}</span>}
    </NowCard>
  );
}

/** One new person, for whoever leads them: what they want to show, the lead's own part, then theirs. */
export function FirstMonth({
  company,
  firstName,
  me,
  month,
}: OfMonth & {
  firstName: string;
  /** Whoever is reading. */
  me: string;
}) {
  const t = useExtracted();
  const { buddy, id: personId, items, shown, today, week, weeks } = month;

  const mine = items.filter(({ who }) => who?.id === me);

  // Something they do and somebody else checks is both people's. A talk with whoever reads is on theirs alone.
  const theirs = items.filter(
    (item) =>
      item.kind !== "say" &&
      (item.day > 0 || !item.who) &&
      !(item.kind === "meet" && mine.includes(item)),
  );

  const others = items.filter(
    (item) => !mine.includes(item) && !theirs.includes(item) && item.who !== null,
  );

  return (
    <>
      <Weeks week={week} weeks={weeks} />
      {shown.map((one) => (
        <Shown company={company} firstName={firstName} key={one.id} shown={one} />
      ))}
      {mine.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "Title over what whoever is reading does for a new person.",
              message: "For you",
            })}
          </PageSectionTitle>
          <ListGroup>
            {mine.map((item) => (
              <PartRow by="asked" company={company} item={item} key={item.workId} month={month} />
            ))}
          </ListGroup>
        </PageSection>
      )}
      {others.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "Title over what other people at a company do for a new person.",
              message: "For others",
            })}
          </PageSectionTitle>
          <ListGroup>
            {others.map((item) => (
              <PartRow by="leads" company={company} item={item} key={item.workId} month={month} />
            ))}
          </ListGroup>
        </PageSection>
      )}
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Title over what a new person does in their first month. {name} is them.",
            message: "For {name}",
            values: { name: firstName },
          })}
        </PageSectionTitle>
        <ListGroup>
          {theirs.map((item) => (
            <ListRow className="items-center" key={item.workId}>
              <ListRowIcon>
                <MonthIcon {...item} />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{item.title}</ListRowTitle>
              </ListRowContent>
              <StateMark state={toState(item)} />
            </ListRow>
          ))}
        </ListGroup>
      </PageSection>
      <BuddyRow
        buddy={buddy}
        company={company}
        firstName={firstName}
        personId={personId}
        today={today}
      />
    </>
  );
}
