"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { type Standing, StandingRowContent } from "@zoonk/learn/_components/standing-row";
import {
  WEEK_DAY_CLASS,
  WEEK_ROW_CLASS,
  WeekDayLetter,
  WeekDayRing,
} from "@zoonk/learn/_components/week-row";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { ClockIcon, TargetIcon } from "lucide-react";
import { ADAPTERS } from "../../design/moments/celebration-specimens";
import { DAY_MS, MONDAY } from "./specimen-dates";
import { SpecimenPage } from "./specimen-page";

const TASKS = 3;
const SUNDAY = 6;
const GOAL_MINUTES = 45;

type DayLook = "before" | "done" | "missed" | "part" | "rest" | "todo";

function makeWeek(looks: readonly DayLook[], todayIndex: number) {
  return looks.map((look, index) => ({
    completed: look === "done" ? TASKS : Number(look === "part"),
    date: new Date(MONDAY + index * DAY_MS),
    goalMinutes: GOAL_MINUTES,
    hitGoal: look === "done",
    isToday: index === todayIndex,
    kind: look === "before" ? ("beforeStart" as const) : getKind(look),
    minutes: look === "done" ? GOAL_MINUTES : 0,
    studied: look === "done" || look === "part",
    total: TASKS,
  }));
}

function getKind(look: DayLook) {
  return look === "rest" ? ("rest" as const) : ("study" as const);
}

type Shot = {
  looks: readonly DayLook[];
  marked?: boolean;
  standing: Standing;
  today: number;
  words: string;
};

const SHOTS: Record<string, Shot> = {
  ahead: {
    looks: ["done", "done", "done", "done", "done", "todo", "rest"],
    standing: "ahead",
    today: 4,
    words: "1 day ahead",
  },
  behind: {
    looks: ["missed", "missed", "missed", "missed", "todo", "todo", "todo"],
    marked: true,
    standing: "behind",
    today: 4,
    words: "Behind",
  },
  first: {
    looks: ["before", "before", "before", "before", "todo", "todo", "todo"],
    standing: "first",
    today: 4,
    words: "Day 1",
  },
  long: {
    looks: ["done", "missed", "done", "missed", "part", "todo", "todo"],
    marked: true,
    standing: "ahead",
    today: 4,
    words: "2 dias de vantagem sobre o plano",
  },
  "on-track": {
    looks: ["done", "done", "done", "done", "part", "todo", "todo"],
    standing: "onTrack",
    today: 4,
    words: "Up to date",
  },
  rest: {
    looks: ["done", "done", "missed", "done", "done", "rest", "todo"],
    standing: "onTrack",
    today: 5,
    words: "Up to date",
  },
};

function Row({ shot }: { shot: Shot }) {
  const days = makeWeek(shot.looks, shot.today);

  return (
    <ListGroup>
      <ListRowButton>
        <ListRowIcon>
          <TargetIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>Missions</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>+50</ListRowTrailing>
      </ListRowButton>

      <ListRowButton>
        <StandingRowContent
          days={days}
          localDate={new Date(MONDAY + shot.today * DAY_MS)}
          markedDate={shot.marked ? new Date(MONDAY + SUNDAY * DAY_MS) : null}
          standing={shot.standing}
        >
          {shot.words}
        </StandingRowContent>
      </ListRowButton>
    </ListGroup>
  );
}

/** The week the row opens: the same days as rings a learner can read one by one. */
function Sheet() {
  const shot = SHOTS["on-track"];

  if (!shot) {
    return null;
  }

  const localDate = new Date(MONDAY + shot.today * DAY_MS);

  return (
    <>
      <h1 className="text-title">Up to date</h1>
      <ol className={WEEK_ROW_CLASS}>
        {makeWeek(shot.looks, shot.today).map((day) => (
          <li className={WEEK_DAY_CLASS} key={day.date.toISOString()}>
            <WeekDayRing day={day} localDate={localDate} />
            <WeekDayLetter date={day.date} isToday={day.isToday} />
          </li>
        ))}
      </ol>
      <ListGroup>
        <ListRowButton>
          <ListRowIcon>
            <ClockIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>Time a day</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing>45 min</ListRowTrailing>
        </ListRowButton>
      </ListGroup>
    </>
  );
}

export function StandingRowSpecimen({ state }: { state: string }) {
  const shot = SHOTS[state];

  return (
    <LearnProvider adapters={ADAPTERS}>
      <SpecimenPage>{shot ? <Row shot={shot} /> : <Sheet />}</SpecimenPage>
    </LearnProvider>
  );
}
