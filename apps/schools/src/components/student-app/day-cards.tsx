"use client";

import { getSubjectPath } from "@/lib/own-subject-paths";
import { showComingDay } from "@/lib/school-clock";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type StudentDay as Day, type DayItem } from "@zoonk/core/schools/student/day-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { Door, Doors } from "../look/doors";
import { FirstCards } from "../look/first-ones";
import { useTestDays } from "../tests/use-test-days";
import { ItemDoor } from "./item-door";
import { getOwnSubjectPicture } from "./item-picture";

export type SchoolEvent = { day: string; title: string };

/** And the fourth says how many more there are. */
const MOST = 3;

/** A day that passed isn't shown: something late is simply next. */
function useDueDay() {
  const showDays = useTestDays();

  return ({ item: { dueOn, opensOn }, today }: { item: DayItem; today: string }) =>
    dueOn && dueOn >= today ? showDays({ day: dueOn, opensOn, today }) : undefined;
}

/** One short line about each thing, where there's something to say of it. */
export function useDayLines(today: string) {
  const t = useExtracted();
  const dueDay = useDueDay();

  const checked = t({
    description: "On a student's Today, under work of theirs that came back from their teacher.",
    message: "Your teacher checked it",
  });

  return {
    checked,
    due: (item: DayItem) => (item.hasWords ? checked : dueDay({ item, today })),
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
  const lines = useDayLines(today);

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
      <ItemDoor item={item} key={item.key} languages={languages}>
        {lines.checked}
      </ItemDoor>
    )),
    ...due.map((item) => (
      <ItemDoor item={item} key={item.key} languages={languages}>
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

  return (
    <Doors>
      <FirstCards cards={cards} most={MOST} />
      {after}
    </Doors>
  );
}
