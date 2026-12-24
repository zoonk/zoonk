import { StateMark } from "@/components/results/state-mark";
import { getHref } from "@/components/today/get-href";
import { getCompanyPath } from "@/lib/company-paths";
import { toIsoDay } from "@/lib/days";
import { MY_MONTH_PATH } from "@/lib/month-paths";
import { type ShownMonthItem } from "@zoonk/core/teams/path/month-contract";
import { type TodayItem, type seeToday } from "@zoonk/core/teams/today/see-today";
import {
  CURRENT_ROW_CLASS,
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { formatTimeOfDay, formatWeekdayName } from "@zoonk/utils/date-format";
import { CalendarDaysIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { MonthBars } from "./month-bars";
import { MonthIcon } from "./month-icon";
import { RoundTick } from "./round-tick";
import { useWhoWords } from "./who-words";

type Month = NonNullable<z.output<typeof seeToday.output>["month"]>;

type Row = {
  company: string;
  item: ShownMonthItem;
  /** What opens it, for a course or a practice. */
  open: TodayItem | undefined;
};

/** Whoever checks it says it's done, so there's nothing to press. */
function isTicked({ kind, who }: ShownMonthItem): boolean {
  return kind === "meet" || (kind === "do" && who === null);
}

/** The hour of something for today. What's left from another day has none anymore. */
function Hour({ item: { at, dueOn }, today }: { item: ShownMonthItem; today: Date }) {
  const locale = useAppLocale();
  const isToday = Number(dueOn) === Number(today);

  return (
    <span className="text-muted-foreground w-16 shrink-0 self-center font-mono text-xs tabular-nums">
      {at && isToday && <time dateTime={at}>{formatTimeOfDay({ locale, time: at })}</time>}
    </span>
  );
}

function RowWords({ item }: { item: ShownMonthItem }) {
  const wordsOf = useWhoWords();
  const words = wordsOf(item);

  return (
    <>
      <ListRowIcon>
        <MonthIcon {...item} />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{item.title}</ListRowTitle>
        {words && <ListRowDescription>{words}</ListRowDescription>}
      </ListRowContent>
    </>
  );
}

function TodayRow({
  company,
  isCurrent,
  item,
  lead,
  open,
}: Row & { isCurrent: boolean; lead: React.ReactNode }) {
  const t = useExtracted();
  const href = open ? getHref(company, open) : null;
  const words = <RowWords item={item} />;

  if (href && !item.doneOn && !isCurrent) {
    return (
      <ListRowLink href={href}>
        {lead}
        {words}
      </ListRowLink>
    );
  }

  return (
    <ListRow
      aria-current={isCurrent ? "step" : undefined}
      className={isCurrent ? `items-center ${CURRENT_ROW_CLASS}` : "items-center"}
    >
      {lead}
      {words}
      {item.doneOn && <StateMark state="done" />}
      {!item.doneOn && isTicked(item) && (
        <RoundTick by="theirs" company={company} title={item.title} workId={item.workId} />
      )}
      {!item.doneOn && href && (
        <LearnLink className={buttonVariants({ size: "sm" })} href={href}>
          {item.startedOn
            ? t("Continue")
            : t({
                description:
                  "[start-button] Begins an activity, lesson, goal, or other learning flow.",
                message: "Start",
              })}
        </LearnLink>
      )}
    </ListRow>
  );
}

function Week({
  isTodayDone,
  today,
  week,
}: {
  isTodayDone: boolean;
  today: Date;
  week: readonly Date[];
}) {
  const locale = useAppLocale();

  const toState = (day: Date) => {
    if (Number(day) === Number(today)) {
      return isTodayDone ? "done" : "under";
    }

    return day < today ? "done" : "ahead";
  };

  return (
    <MonthBars
      bars={week.map((day) => ({
        id: toIsoDay(day),
        is: toState(day),
        isCurrent: Number(day) === Number(today),
        label: formatWeekdayName({ locale, weekday: day.getUTCDay(), width: "short" }),
      }))}
    />
  );
}

/** Today's part of a first month: where they are in the week, what's for today in order, and the way to the rest. */
export function MonthToday({
  company,
  month: { isMore, items, open, week },
  today,
}: {
  company: string;
  month: Month;
  today: Date;
}) {
  const t = useExtracted();
  const openOf = (item: ShownMonthItem) => open.find(({ id }) => id === item.workId);
  // What's ticked wears its circle. What opens has the one button, once it's what comes first.
  const first = items.find((item) => !item.doneOn && (isTicked(item) || openOf(item)));
  const next = first && openOf(first) ? first : undefined;

  const hasHours = items.some(({ at, dueOn }) => at && Number(dueOn) === Number(today));

  return (
    <>
      {week.length > 1 && (
        <Week
          isTodayDone={items.length > 0 && items.every(({ doneOn }) => doneOn !== null)}
          today={today}
          week={week}
        />
      )}
      {items.length === 0 && (
        <p className="text-title text-balance">
          {t({
            description:
              "On a new person's Today page, on a day with nothing of their first month.",
            message: "Nothing for today",
          })}
        </p>
      )}
      <div className="flex flex-col gap-6">
        {items.length > 0 && (
          <ListGroup>
            {items.map((item) => (
              <TodayRow
                company={company}
                isCurrent={item === next}
                item={item}
                key={item.workId}
                lead={hasHours && <Hour item={item} today={today} />}
                open={openOf(item)}
              />
            ))}
          </ListGroup>
        )}
        {isMore && (
          <ListGroup>
            <ListRowLink href={getCompanyPath(company, MY_MONTH_PATH)}>
              <ListRowIcon>
                <CalendarDaysIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>
                  {t({
                    description:
                      "Row on a new person's Today page. Opens everything in their first month at a company.",
                    message: "Your first month",
                  })}
                </ListRowTitle>
              </ListRowContent>
            </ListRowLink>
          </ListGroup>
        )}
      </div>
    </>
  );
}
