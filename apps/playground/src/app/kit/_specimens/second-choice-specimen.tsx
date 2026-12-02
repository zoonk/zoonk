"use client";

import {
  QuestionActions,
  QuestionBack,
  QuestionMainAction,
  QuestionSecondAction,
} from "@zoonk/learn/_components/question-actions";
import { TaskActionBar, TaskBody } from "@zoonk/learn/_components/task-layout";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { ADAPTERS } from "../../design/moments/celebration-specimens";
import { AskBuddy } from "./task-screen";

type Shot = { back?: boolean; buddy?: boolean; main: string; second: string; title: string };

const SHOTS: Record<string, Shot> = {
  alone: { main: "Approve", second: "Deny", title: "Log in to the Zoonk CLI" },
  back: {
    back: true,
    main: "Start",
    second: "Stop for today",
    title: "Writing very big and very small numbers",
  },
  buddy: {
    back: true,
    buddy: true,
    main: "Skip them",
    second: "Keep them",
    title: "Skip 6 lessons you already know?",
  },
  long: {
    back: true,
    buddy: true,
    main: "Pular as 6 lições que você já sabe",
    second: "Manter todas no plano",
    title: "Pular 6 lições que você já sabe?",
  },
};

export function SecondChoiceSpecimen({ state }: { state: string }) {
  const shot = SHOTS[state] ?? SHOTS.back;

  if (!shot) {
    return null;
  }

  return (
    <LearnProvider adapters={ADAPTERS}>
      <TaskFrame
        bar={
          <TaskActionBar>
            <QuestionActions>
              {shot.back && <QuestionBack />}
              <QuestionSecondAction>{shot.second}</QuestionSecondAction>
              <QuestionMainAction action="continue">{shot.main}</QuestionMainAction>
              {shot.buddy && <AskBuddy />}
            </QuestionActions>
          </TaskActionBar>
        }
        exitHref="/kit"
        fit="always"
      >
        <div className="min-h-0 flex-1 overflow-y-auto">
          <TaskBody>
            <h1 className="text-title">{shot.title}</h1>
          </TaskBody>
        </div>
      </TaskFrame>
    </LearnProvider>
  );
}
