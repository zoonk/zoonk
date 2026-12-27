"use client";

import { type ClassGoal } from "@zoonk/core/schools/goal/class-goal";
import { type StudentDay as Day, type DayItem } from "@zoonk/core/schools/student/day-contract";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { MailIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PickBuddyCard } from "../buddy/pick-buddy-card";
import { OwnBuddy, type SchoolBuddy } from "../buddy/school-buddy";
import { ClassGoalLine } from "../goal/class-goal-line";
import { useTestDays } from "../tests/use-test-days";
import { ItemRow } from "./item-row";
import { type SchoolEvent, SchoolEvents } from "./school-events";
import { CatchUpCard, TopCard } from "./top-card";

function Items({
  endOf,
  items,
  lead,
  title,
}: {
  endOf?: (item: DayItem) => React.ReactNode;
  items: readonly DayItem[];
  lead?: React.ReactNode;
  title: string;
}) {
  return (
    items.length > 0 && (
      <PageSection>
        <PageSectionTitle>{title}</PageSectionTitle>
        <ListGroup>
          {items.map((item) => (
            <ItemRow end={endOf?.(item)} item={item} key={item.key} lead={lead} />
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}

function NothingToDo({
  buddy,
  hasLessons,
  hasNews,
}: {
  buddy: SchoolBuddy | null;
  hasLessons: boolean;
  hasNews: boolean;
}) {
  const t = useExtracted();

  if (!hasLessons) {
    return (
      !hasNews && (
        <p className="text-muted-foreground text-base">
          {t({
            description: "On a student's Today when no test or school event is near.",
            message: "Nothing coming up",
          })}
        </p>
      )
    );
  }

  return (
    <p className="flex items-center gap-2.5 text-base">
      {buddy && (
        <OwnBuddy buddy={buddy} className="me-2 [--buddy-height:7rem]" expression="cheer" />
      )}
      <DoneMark className="size-5" />
      {t({ description: "On a student's Today when nothing is left to do.", message: "All done" })}
    </p>
  );
}

/** A student's Today: one thing to do, what's due, and nothing about what they owe. */
export function StudentDay({
  day: { catchUp, due, isInClass, next, replies, tests, top },
  events,
  goal,
  hasLessons,
  languages,
  me: { buddy, personId },
  today,
}: {
  day: Day;
  events: readonly SchoolEvent[];
  goal: ClassGoal | null;
  /** Without lessons there's nothing to do here, only days to know about. */
  hasLessons: boolean;
  languages: string[];
  me: { buddy: SchoolBuddy | null; personId: string };
  today: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const showDays = useTestDays();

  // A day that passed isn't shown: something late is simply next.
  const dueDay = ({ dueOn, opensOn }: DayItem) =>
    dueOn && dueOn >= today ? showDays({ day: dueOn, opensOn, today }) : null;

  const testEnd = (item: DayItem) => {
    if (item.isAgain) {
      return t({
        description: "Takes a test they already handed in once more.",
        message: "Try again",
      });
    }

    return item.isMissed
      ? t({
          description: "A test a student missed, which only their teacher can give them.",
          message: "With your teacher",
        })
      : dueDay(item);
  };

  // The teacher wrote about it and would like another try.
  const dueEnd = (item: DayItem) => (
    <>
      {item.hasWords && (
        <>
          <MailIcon aria-hidden="true" className="text-foreground size-4" />
          <span className="sr-only">{t("Your teacher wrote")}</span>
        </>
      )}
      {dueDay(item)}
    </>
  );

  const [first = null, ...others] = next;
  const now = top ?? first;

  // One thing to do now. Someone who was away starts there, and the class's lesson waits its turn. A test
  // that's open closes, so it comes before both.
  const hasMissed = (catchUp ?? []).some(({ items }) => items.length > 0);
  const isAwayFirst = hasMissed && !isInClass && now?.kind !== "test";

  return (
    <div className="flex flex-col gap-10">
      <div className="relative flex flex-col gap-3 empty:hidden">
        {/* It stands on the first card's edge, in the title's own row, so it takes no room of its own. */}
        {buddy && (now ?? catchUp) && (
          <span className="pointer-events-none absolute inset-e-5 bottom-full sm:inset-e-7">
            <OwnBuddy buddy={buddy} className="[--buddy-height:4.75rem]" />
          </span>
        )}
        {now && !isAwayFirst && <TopCard item={now} languages={languages} today={today} />}
        {catchUp && (
          <CatchUpCard
            days={catchUp
              .map(({ day }) => formatIsoDate({ isoDate: day, locale, role: "weekday", today }))
              .join(", ")}
            hasToDo={hasMissed}
            isFirst={isAwayFirst}
          />
        )}
        {hasLessons && !buddy && <PickBuddyCard personId={personId} />}
      </div>

      {!now && !catchUp && (
        <NothingToDo
          buddy={buddy}
          hasLessons={hasLessons}
          hasNews={[events, tests, replies].some((list) => list.length > 0)}
        />
      )}

      <SchoolEvents events={events} today={today} />
      <Items endOf={dueEnd} items={isAwayFirst && now ? [now, ...due] : due} title={t("To do")} />
      <Items
        items={replies}
        lead={<MailIcon aria-hidden="true" className="text-muted-foreground size-4" />}
        title={t("Your teacher wrote")}
      />
      <Items endOf={testEnd} items={tests} title={t("Tests")} />
      <Items items={others} title={t("Next lessons")} />
      {goal && <ClassGoalLine goal={goal} />}
    </div>
  );
}
