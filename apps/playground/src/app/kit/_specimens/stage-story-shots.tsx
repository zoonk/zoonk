"use client";

import { StageLabel, StageObject, StageTitle } from "@zoonk/learn/_components/stage";
import {
  StageEnergy,
  StageGoal,
  StageLevel,
  StageWeek,
} from "@zoonk/learn/_components/stage-objects";
import { DuelShowdown, type DuelShowdownFacts } from "@zoonk/learn/checkpoints/duel-showdown";
import { ArrowUpIcon, BrainIcon } from "lucide-react";
import { BUDDY } from "../../design/moments/celebration-specimens";
import { DUEL_SIZES } from "./duel-fixtures";
import { readBeat } from "./next-fixtures";
import { type StageShot } from "./stage-screen";
import { Buddy } from "./stage-shot-parts";

const WEEK = readBeat("first-lesson-of-the-day", "week");
const DUEL_ANSWER_POINTS = 36;

const DUEL_WON: DuelShowdownFacts = {
  answered: DUEL_SIZES.stage.questions,
  badge: true,
  brainPower: DUEL_SIZES.stage.brainPower + DUEL_ANSWER_POINTS,
  correct: 6,
  outcome: "won",
  passMark: DUEL_SIZES.stage.passMark,
  rematch: null,
};

const DUEL_LOST: DuelShowdownFacts = {
  ...DUEL_WON,
  badge: false,
  brainPower: 0,
  correct: 3,
  outcome: "lost",
  rematch: { href: "/kit", later: "/kit", title: "Rematch" },
};

export function getStoryShots(arrives: boolean): Record<string, StageShot> {
  const beat = arrives ? { delayMs: 0 } : null;

  return {
    belt: {
      body: (
        <>
          <StageObject>
            <Buddy beltColor="orange" expression="cheer" />
          </StageObject>
          <StageTitle>Orange belt!</StageTitle>
        </>
      ),
    },
    energy: {
      body: (
        <>
          <StageObject>
            <StageEnergy energy={80} from={arrives ? 60 : undefined} />
          </StageObject>
          <StageTitle>Energy</StageTitle>
        </>
      ),
    },
    goal: {
      body: (
        <>
          <StageObject>
            <StageGoal arrives={arrives} before={0.38} gained={0.03} />
          </StageObject>
          <StageTitle>ENEM preparation</StageTitle>
          <StageLabel tone="success">
            <ArrowUpIcon aria-hidden="true" />3 today
          </StageLabel>
        </>
      ),
    },
    level: {
      body: (
        <>
          <StageObject>
            <StageLevel arrives={beat} color="yellow" level={4} />
          </StageObject>
          <StageTitle>Level 4</StageTitle>
          <StageLabel tone="brain">
            <BrainIcon aria-hidden="true" />
            +20
          </StageLabel>
        </>
      ),
    },
    loss: {
      body: <DuelShowdown arrives={arrives} buddy={null} facts={DUEL_LOST} />,
      second: "Review",
    },
    week: {
      body: (
        <>
          <StageObject>
            <StageWeek arrives={arrives} days={WEEK.days} today={WEEK.today} />
          </StageObject>
          <StageTitle>2 days this week</StageTitle>
        </>
      ),
    },
    win: {
      body: <DuelShowdown arrives={arrives} buddy={BUDDY} facts={DUEL_WON} />,
      second: "Review",
    },
  };
}
