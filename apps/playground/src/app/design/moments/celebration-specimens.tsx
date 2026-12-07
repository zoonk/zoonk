"use client";

import { MomentReadouts } from "@zoonk/learn/_components/moment-readouts";
import { StepDetail, StepHeader } from "@zoonk/learn/_components/step-card";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { MissionMoment } from "@zoonk/learn/missions/mission-moment";
import { MockResultAnswers } from "@zoonk/learn/mock/mock-result-answers";
import { ScoreHeading } from "@zoonk/learn/mock/mock-result-score";
import { MomentSavingTitle } from "@zoonk/learn/session/moment-header";

type Missions = React.ComponentProps<typeof MissionMoment>["missions"];

export const BUDDY: LearnBuddy = {
  beltColor: "yellow",
  energy: 80,
  glasses: "round",
  kind: "zu",
  name: null,
  studiedToday: true,
};

const BONUS = 50;

export function ignore() {
  // Nothing to record.
}

export const ADAPTERS: React.ComponentProps<typeof LearnProvider>["adapters"] = {
  analytics: { track: ignore },
  linkComponent: ({ children, className, href }) => (
    <a className={className} href={href}>
      {children}
    </a>
  ),
  loadCountries: async () => [],
  routes: { buddy: "#", journey: "#", signUp: "#", today: "#", upgrade: "#" },
};

const ONE_DONE: Missions = [
  { done: 1, kind: "review", status: "done", total: 1 },
  { done: 1, kind: "somethingNew", status: "done", total: 1 },
  { done: 0, kind: "practice", minutes: 6, status: "todo", total: 1 },
];

const ALL_DONE: Missions = [
  { done: 1, kind: "review", status: "done", total: 1 },
  { done: 1, kind: "somethingNew", status: "done", total: 1 },
  { done: 1, kind: "practice", status: "done", total: 1 },
];

function Variant({ children }: { children: React.ReactNode }) {
  return <p className="text-muted-foreground text-xs">{children}</p>;
}

export function TaskEndSpecimen() {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <div className="flex flex-col gap-10">
        <div className="max-w-column flex flex-col items-start gap-6">
          <StepHeader>
            <p className="text-title">Practice done</p>
            <StepDetail>
              The ones you missed come back another day, when they stick better.
            </StepDetail>
          </StepHeader>
          <MomentReadouts
            brainPower={24}
            facts={["Review on Oct 28"]}
            score={{ answered: 5, correct: 4 }}
          />
        </div>
        <div className="flex flex-col gap-3">
          <Variant>While it saves</Variant>
          <p className="text-title max-w-column">
            <MomentSavingTitle />
          </p>
        </div>
      </div>
    </LearnProvider>
  );
}

export function MissionDoneSpecimen() {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <div className="max-w-column">
        <MissionMoment
          completed={["somethingNew"]}
          fullMeal={{ bonus: BONUS, paid: false }}
          missions={ONE_DONE}
        />
      </div>
    </LearnProvider>
  );
}

export function MissionsCompleteSpecimen() {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <div className="max-w-column">
        <MissionMoment
          completed={["practice"]}
          fullMeal={{ bonus: BONUS, paid: true }}
          missions={ALL_DONE}
        />
      </div>
    </LearnProvider>
  );
}

const MOCK_RESULT = {
  areas: [],
  blank: 2,
  calibration: null,
  coherence: null,
  correct: 30,
  irt: { high: 690, low: 610, scale: { max: 1000, min: 0 }, score: 650, se: 0.2, theta: 0.7 },
  minutesUsed: 86,
  net: null,
  plannedMinutes: 90,
  preparation: null,
  previous: null,
  scoring: "irt",
  topics: [],
  total: 45,
  unansweredAtTimeout: 0,
} satisfies React.ComponentProps<typeof ScoreHeading>["result"];

export function MockEndSpecimen() {
  return (
    <div className="max-w-column flex flex-col gap-6">
      <ScoreHeading counts="rightAnswers" result={MOCK_RESULT} title="Mock exam 2" />
      <MockResultAnswers result={MOCK_RESULT} />
    </div>
  );
}
