"use client";

import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { MomentReadouts } from "@zoonk/learn/_components/moment-readouts";
import { StatTile, StatTiles } from "@zoonk/learn/_components/stat-tile";
import { StepDetail, StepHeader, StepTitleNumber } from "@zoonk/learn/_components/step-card";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { MissionMoment } from "@zoonk/learn/missions/mission-moment";
import { MomentSavingTitle } from "@zoonk/learn/session/moment-header";
import { CheckIcon, MinusIcon, XIcon } from "lucide-react";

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

export function MockEndSpecimen() {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <div className="max-w-column flex flex-col items-start gap-6">
        <div className="flex flex-col items-start gap-1.5">
          <Eyebrow>Mock exam 2 done</Eyebrow>
          <p className="text-title">
            <StepTitleNumber>610–690</StepTitleNumber>
          </p>
          <StepDetail className="text-sm">Estimated score · ENEM · Natural Sciences</StepDetail>
        </div>
        <StatTiles className="flex flex-wrap [&>li]:min-w-max [&>li]:flex-1">
          <StatTile icon={<CheckIcon />} label="Right" tone="success" value="30" />
          <StatTile icon={<XIcon />} label="Wrong" tone="danger" value="13" />
          <StatTile icon={<MinusIcon />} label="Blank" value="2" />
        </StatTiles>
      </div>
    </LearnProvider>
  );
}
