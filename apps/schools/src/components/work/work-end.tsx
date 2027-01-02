"use client";

import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type ClassGoal } from "@zoonk/core/schools/goal/class-goal";
import { type FinishedLesson } from "@zoonk/core/schools/work/finish-lesson";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { TaskBody } from "@zoonk/learn/_components/task-layout";
import { MomentHeader } from "@zoonk/learn/session/moment-header";
import { ClassGoalLine } from "../goal/class-goal-line";
import { getKindPicture } from "../look/kind-stickers";
import { useOwnStudent } from "../student-app/own-student";
import { isTeen } from "../student-app/student-ages";
import { AnswerMarks } from "./answer-marks";

const NEXT_SIZE = 48;

export type NextLesson = { picture: LessonIcon | null; title: string };

/** What they did, what it did for their class and what's next. No score, no prize and nothing to come back for. */
export function WorkEnd({
  cheer,
  finished,
  goal = null,
  next,
  title,
}: {
  /** Who's glad about it, above the title. */
  cheer?: React.ReactNode;
  finished: FinishedLesson;
  /** How far it took their class this week. */
  goal?: ClassGoal | null;
  /** Over the button that opens it. */
  next?: NextLesson | null;
  title: string;
}) {
  const isOlder = isTeen(useOwnStudent()?.age ?? null);

  return (
    <TaskBody className="items-center text-center">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 *:data-[slot=moment-header]:items-center">
        {cheer}
        <MomentHeader title={title} />
        <AnswerMarks finished={finished} />
        {goal && (
          <ClassGoalLine className="w-full max-w-sm pt-2" goal={goal} hasBuddies={!isOlder} />
        )}
      </div>
      {next && (
        <p className="flex items-center gap-3 text-start">
          <LessonPicture
            className="size-12 shrink-0"
            picture={next.picture ?? getKindPicture("lesson")}
            size={NEXT_SIZE}
          />
          <span className="text-base font-medium text-pretty">{next.title}</span>
        </p>
      )}
    </TaskBody>
  );
}
