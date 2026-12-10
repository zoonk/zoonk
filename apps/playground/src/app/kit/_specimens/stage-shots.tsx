"use client";

import { Readout } from "@zoonk/learn/_components/finish-readout";
import { StageLabel, StageObject, StageReadouts, StageTitle } from "@zoonk/learn/_components/stage";
import { FixedMarks } from "@zoonk/learn/_components/stage-readouts";
import { AwardIcon } from "lucide-react";
import { type StageShot } from "./stage-screen";
import { Answers, BrainPower, Buddy, LESSON, MANY, REVIEW, Time } from "./stage-shot-parts";
import { getStoryShots } from "./stage-story-shots";

function getTaskEndShots(arrives: boolean): Record<string, StageShot> {
  return {
    certificate: {
      body: (
        <>
          <StageObject>
            <div className="border-border bg-card mb-4 flex h-44 w-64 flex-col items-center justify-center gap-3.5 rounded-xl border shadow-sm">
              <span className="bg-foreground text-background flex size-14 items-center justify-center rounded-full">
                <AwardIcon aria-hidden="true" className="size-7" />
              </span>
              <span className="bg-foreground/70 rounded-meter h-1.5 w-32" />
              <span className="bg-surface-3 rounded-meter h-1.5 w-20" />
            </div>
          </StageObject>
          <StageTitle>Certificate earned</StageTitle>
          <StageLabel>Atomic physics</StageLabel>
        </>
      ),
      second: "View",
    },
    "done-lesson": {
      body: (
        <>
          <StageObject>
            <Buddy expression="happy" />
          </StageObject>
          <StageTitle>Lesson complete</StageTitle>
          <StageReadouts>
            <BrainPower arrives={arrives} points={20} />
            <Answers arrives={arrives} marks={LESSON} />
          </StageReadouts>
        </>
      ),
    },
    "done-practice": {
      body: (
        <>
          <StageObject>
            <Buddy expression="cheer" />
          </StageObject>
          <StageTitle>Practice complete</StageTitle>
          <StageReadouts>
            <BrainPower arrives={arrives} points={12} />
            <Readout label="3 mistakes fixed" size="stage">
              <FixedMarks count={3} />
            </Readout>
          </StageReadouts>
        </>
      ),
    },
    "done-review": {
      body: (
        <>
          <StageObject>
            <Buddy expression="happy" />
          </StageObject>
          <StageTitle>Review complete</StageTitle>
          <StageReadouts>
            <BrainPower arrives={arrives} points={9} />
            <Answers arrives={arrives} marks={REVIEW} />
          </StageReadouts>
        </>
      ),
    },
    long: {
      body: (
        <>
          <StageObject>
            <Buddy expression="proud" />
          </StageObject>
          <StageTitle>Why doesn&apos;t the electron fall into the nucleus?</StageTitle>
          <StageReadouts>
            <BrainPower arrives={arrives} points={1240} />
            <Answers arrives={arrives} marks={MANY} />
            <Time label="time" minutes={48} />
          </StageReadouts>
        </>
      ),
    },
    mission: {
      body: (
        <>
          <StageObject>
            <Buddy expression="happy" />
          </StageObject>
          <StageTitle>Mission done</StageTitle>
          <StageLabel>Finish a lesson</StageLabel>
        </>
      ),
    },
    three: {
      body: (
        <>
          <StageObject>
            <Buddy expression="happy" />
          </StageObject>
          <StageTitle>Lesson complete</StageTitle>
          <StageReadouts>
            <BrainPower arrives={arrives} points={20} />
            <Answers arrives={arrives} marks={LESSON} />
            <Time label="time" minutes={6} />
          </StageReadouts>
        </>
      ),
    },
  };
}

export function getStageShots(arrives: boolean): Record<string, StageShot> {
  return { ...getTaskEndShots(arrives), ...getStoryShots(arrives) };
}
