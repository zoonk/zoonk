"use client";

import { HomeMonth } from "@/components/home/home-month";
import { HomeQueue } from "@/components/home/home-queue";
import { FirstMonth } from "@/components/path/first-month";
import { readWords } from "@/lib/read-words";
import { orderQueue } from "@zoonk/core/teams/today/order-queue";
import { type TodayItem } from "@zoonk/core/teams/today/see-today";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { ADDRESS, toId } from "./team-day";
import { TeamChildPage, TeamPage } from "./team-frame";
import { useMainLaw } from "./team-local";
import { FINCH_HOME, INITIALS, LEO, NINA, NOAH } from "./team-people";

type Item = ComponentProps<typeof FirstMonth>["month"]["items"][number];

const FIRST_DAY = new Date("2027-01-04");

const LEAD = { as: "lead", id: toId(1), look: INITIALS, name: LEO.name } as const;
const BUDDY = { as: "buddy", id: toId(2), look: INITIALS, name: NINA.name } as const;

type Planned = Pick<Item, "kind" | "title"> & Partial<Item>;

/** Days are counted in calendar days here, which is all the screens show of them. */
function toItems(planned: readonly Planned[]): Item[] {
  return planned.map((item, index) => ({
    at: null,
    day: 1,
    doneOn: null,
    dueOn: FIRST_DAY,
    isRequired: false,
    picture: null,
    startedOn: null,
    who: null,
    workId: toId(index + 1),
    ...item,
  }));
}

function toOpen(open: Pick<TodayItem, "id" | "title"> & Partial<TodayItem>): TodayItem {
  return {
    atTime: null,
    chapter: null,
    dueOn: null,
    givenBy: null,
    isExcused: false,
    isRequired: false,
    isStarted: false,
    kind: "training",
    language: null,
    lessons: null,
    minutes: null,
    nextLessonId: null,
    picture: null,
    situationId: null,
    trainingId: null,
    waitsFor: null,
    waitsForPerson: null,
    who: null,
    words: null,
    ...open,
  };
}

export function FirstDay() {
  const t = useExtracted("teamDemo");
  const locale = useAppLocale();
  const law = useMainLaw();

  const items = toItems([
    { doneOn: FIRST_DAY, kind: "do", title: t("Get your headset from {name}", { name: "Ruth" }) },
    { at: "10:00", kind: "learn", title: t("How we answer customers") },
    { at: "11:00", kind: "meet", title: t("Coffee together"), who: BUDDY },
    { at: "14:00", kind: "do", title: t("Listen to three calls"), who: BUDDY },
  ]);

  const month = {
    isFirstDay: true,
    items,
    open: items
      .filter(({ kind }) => kind === "learn")
      .map(({ title, workId }) => toOpen({ id: workId, title })),
  };

  const mine = {
    answers: [],
    comingBack: [],
    finished: [],
    leavesOn: null,
    month,
    nowOwns: null,
    open: [
      toOpen({
        dueOn: new Date("2027-01-15"),
        id: toId(items.length + 1),
        isRequired: true,
        lessons: { done: 0, total: law.lessons.length },
        title: readWords(law.name, locale),
        waitsFor: "lessons",
      }),
    ],
    returns: 0,
    returnsLater: false,
    toShow: [],
    today: FIRST_DAY,
  };

  return (
    <TeamPage
      at="home"
      hasTitle={false}
      person={NOAH}
      title={t("Welcome, {name}", { name: "Noah" })}
    >
      <HomeQueue
        company={ADDRESS}
        entries={orderQueue({
          home: { decisions: [], today: FIRST_DAY },
          mine,
          newPeople: [],
          questions: [],
        })}
        ground={{ company: FINCH_HOME.color }}
        today={FIRST_DAY}
      />
      <HomeMonth month={month} today={FIRST_DAY} />
    </TeamPage>
  );
}

/** In their second week. */
const LATER = new Date("2027-01-12");

export function NewHire() {
  const t = useExtracted("teamDemo");
  const name = "Noah";

  const items = toItems([
    { dueOn: new Date("2027-01-15"), kind: "meet", title: t("Talk about the week"), who: LEAD },
    { dueOn: new Date("2027-01-29"), kind: "say", title: t("Ready for calls?"), who: LEAD },
    { doneOn: FIRST_DAY, kind: "do", title: t("Get your headset from {name}", { name: "Ruth" }) },
    { doneOn: FIRST_DAY, kind: "learn", title: t("How we answer customers") },
    { doneOn: FIRST_DAY, kind: "do", title: t("Listen to three calls"), who: BUDDY },
    { kind: "learn", startedOn: LATER, title: t("Refunds after 30 days") },
  ]);

  return (
    <TeamChildPage
      actions={
        <Button
          aria-label={t("More")}
          edge="end"
          icon={<EllipsisIcon aria-hidden="true" />}
          size="icon-bar"
          variant="ghost"
        />
      }
      at="team"
      back={t({ description: "The page of the team somebody leads.", message: "Team" })}
      person={LEO}
      title={
        <span className="flex items-center gap-3">
          <PersonAvatar className="size-7" person={NOAH} />
          {t("{name}’s first month", { name })}
        </span>
      }
    >
      <FirstMonth
        company={ADDRESS}
        firstName={name}
        me={LEAD.id}
        month={{
          awayUntil: null,
          buddy: { ...BUDDY, met: 1, until: null },
          id: toId(3),
          isAway: false,
          items,
          me: LEAD.id,
          name: NOAH.name,
          shown: [{ id: toId(1), title: t("“Where is my order?”") }],
          today: LATER,
          week: 2,
          weeks: 4,
        }}
      />
    </TeamChildPage>
  );
}
