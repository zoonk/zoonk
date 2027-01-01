"use client";

import { getSubjectPath } from "@/lib/own-subject-paths";
import { showComingDay } from "@/lib/school-clock";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type StudentDay as Day, type DayItem } from "@zoonk/core/schools/student/day-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Fragment, useState } from "react";
import { Door, Doors } from "../look/doors";
import { useTestDays } from "../tests/use-test-days";
import { ItemDoor } from "./item-door";
import { getOwnSubjectPicture } from "./item-picture";

export type SchoolEvent = { day: string; title: string };

/** Three cards, and the fourth says how many more there are. */
const MOST = 3;

/** A day that passed isn't shown: something late is simply next. */
export function useDueDay() {
  const showDays = useTestDays();

  return ({ item: { dueOn, opensOn }, today }: { item: DayItem; today: string }) =>
    dueOn && dueOn >= today ? showDays({ day: dueOn, opensOn, today }) : undefined;
}

/** One short line under each thing, where there's something to say of it. */
function useLines(today: string) {
  const t = useExtracted();
  const dueDay = useDueDay();
  const wrote = t("Your teacher wrote");

  return {
    due: (item: DayItem) => (item.hasWords ? wrote : dueDay({ item, today })),
    test: (item: DayItem) => {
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
        : dueDay({ item, today });
    },
    wrote,
  };
}

/** What's after the one thing to do now, as pictures: a few, and the rest a press away. */
export function DayCards({
  after,
  day: { due, next, replies, speaking, tests },
  events,
  first,
  hasLanguage,
  languages,
  missed,
  now,
  today,
}: {
  /** The page's own doors, after what there is to do. */
  after: React.ReactNode;
  day: Day;
  events: readonly SchoolEvent[];
  /** Before all of them. */
  first: React.ReactNode;
  /** The first language is what's now. */
  hasLanguage: boolean;
  languages: string[];
  /** What they missed, unless it's what's now. */
  missed: { days: string; title: string } | null;
  now: DayItem | null;
  today: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const lines = useLines(today);
  const [showsAll, setShowsAll] = useState(false);

  const cards = [
    ...(first ? [<Fragment key="first">{first}</Fragment>] : []),
    ...(missed
      ? [
          <Door key="missed" kind="missed" open={{ href: "/catch-up" }} title={missed.title}>
            {missed.days}
          </Door>,
        ]
      : []),
    ...replies.map((item) => (
      <ItemDoor item={item} key={item.key} languages={languages} picture="message">
        {lines.wrote}
      </ItemDoor>
    )),
    ...due.map((item) => (
      <ItemDoor
        item={item}
        key={item.key}
        languages={languages}
        picture={item.hasWords ? "message" : undefined}
      >
        {lines.due(item)}
      </ItemDoor>
    )),
    ...tests.map((item) => (
      <ItemDoor item={item} key={item.key} languages={languages}>
        {lines.test(item)}
      </ItemDoor>
    )),
    ...events.map(({ day, title }) => (
      <Door key={`${day}-${title}`} kind="plan" title={title}>
        {day === today ? t("Today") : showComingDay({ day, locale, today })}
      </Door>
    )),
    ...speaking
      .slice(hasLanguage ? 1 : 0)
      .map(({ subject }) => (
        <Door
          key={subject.id}
          open={{ href: getSubjectPath(subject.id) }}
          picture={getOwnSubjectPicture({ languages, subject })}
          title={readName({ language: locale, languages, name: subject.name })}
        />
      )),
    ...next
      .filter((item) => item !== now)
      .map((item) => <ItemDoor item={item} key={item.key} languages={languages} />),
  ];

  if (cards.length === 0 && !after) {
    return null;
  }

  // One over the limit fits where "1 more" would be.
  const isCut = !showsAll && cards.length > MOST + 1;

  return (
    <Doors>
      {isCut ? cards.slice(0, MOST) : cards}
      {isCut && (
        <Door
          art={
            <span className="bg-background grid size-[60cqw] place-items-center rounded-full">
              <EllipsisIcon aria-hidden="true" className="text-muted-foreground size-[45%]" />
            </span>
          }
          open={{ onClick: () => setShowsAll(true) }}
          title={t({
            description:
              "[waiting] Opens the list of everything that waits for somebody, past the first ones.",
            id: "waitingMore",
            message: "{count, number} more",
            values: { count: cards.length - MOST },
          })}
        />
      )}
      {after}
    </Doors>
  );
}
