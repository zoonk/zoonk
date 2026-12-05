"use client";

import { StageLabel, StageObject, StageReadouts, StageTitle } from "@zoonk/learn/_components/stage";
import {
  StageEnergy,
  StageGoal,
  StageLevel,
  StageWeek,
} from "@zoonk/learn/_components/stage-objects";
import { TricksterArt } from "@zoonk/learn/checkpoints/trickster-art";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { ArrowUpIcon, BrainIcon, RotateCcwIcon } from "lucide-react";
import { DUEL_SIZES } from "./duel-fixtures";
import { DAY_MS, MONDAY } from "./specimen-dates";
import { type StageShot } from "./stage-screen";
import { Answers, BrainPower, Buddy, LESSON, Time } from "./stage-shot-parts";

const TODAY_INDEX = 4;
const WEEK_DONE = [true, true, false, true, true, false, false];

const DAY_TASKS = 3;
const DAY_MINUTES = 14;
const DUEL_ANSWERS = 8;
const DUEL_ANSWER_POINTS = 36;

const WEEK = WEEK_DONE.map((done, index) => ({
  completed: done ? DAY_TASKS : 0,
  date: new Date(MONDAY + index * DAY_MS),
  goalMinutes: 15,
  hitGoal: done,
  isToday: index === TODAY_INDEX,
  kind: "study" as const,
  minutes: done ? DAY_MINUTES : 0,
  studied: done,
  total: DAY_TASKS,
}));

const LOCAL_DATE = new Date(MONDAY + TODAY_INDEX * DAY_MS);
const DUEL_WON = 5;
const DUEL_ROUNDS = 7;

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
      body: (
        <>
          <StageObject>
            <TricksterArt
              className="size-56 sm:size-56 [@media(height<36em)]:size-28"
              outcome="lost"
            />
          </StageObject>
          <StageTitle>Not this time</StageTitle>
          <StageReadouts className="max-w-64 flex-col items-stretch gap-2">
            <MeterParts className="h-3 gap-[3px]">
              {Array.from({ length: DUEL_ROUNDS }, (_, index) => (
                <MeterPart className={index < DUEL_WON ? "bg-success" : undefined} key={index} />
              ))}
            </MeterParts>
            <p className="text-muted-foreground flex justify-between text-xs">
              <span>5 of 7</span>
              <span className="flex items-center gap-1.5">
                <RotateCcwIcon aria-hidden="true" className="size-3.5" />
                Rematch tomorrow
              </span>
            </p>
          </StageReadouts>
        </>
      ),
      second: "Review",
    },
    week: {
      body: (
        <>
          <StageObject>
            <StageWeek arrives={arrives} days={WEEK} localDate={LOCAL_DATE} />
          </StageObject>
          <StageTitle>Done for today</StageTitle>
          <StageReadouts>
            <Time minutes={DAY_MINUTES} />
            <BrainPower arrives={arrives} points={79} />
          </StageReadouts>
        </>
      ),
    },
    win: {
      body: (
        <>
          <StageObject>
            <TricksterArt
              className="size-56 sm:size-56 [@media(height<36em)]:size-28"
              outcome="won"
            />
          </StageObject>
          <StageTitle>You beat the Trickster!</StageTitle>
          <StageReadouts>
            <BrainPower
              arrives={arrives}
              points={DUEL_SIZES.phase.brainPower + DUEL_ANSWER_POINTS}
            />
            <Answers arrives={arrives} marks={LESSON.slice(0, DUEL_ANSWERS)} />
          </StageReadouts>
        </>
      ),
      second: "Review",
    },
  };
}
