"use client";

import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type FinishedLesson } from "@zoonk/core/schools/work/finish-lesson";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { TaskBody } from "@zoonk/learn/_components/task-layout";
import { MomentHeader } from "@zoonk/learn/session/moment-header";
import { getKindPicture } from "../look/kind-stickers";
import { AnswerMarks } from "./answer-marks";

const NEXT_SIZE = 48;

export type NextLesson = { picture: LessonIcon | null; title: string };

/** What they did and what's next. No score, no prize and nothing to come back for. */
export function WorkEnd({
  cheer,
  finished,
  next,
  title,
}: {
  /** Who's glad about it, above the title. */
  cheer?: React.ReactNode;
  finished: FinishedLesson;
  /** Over the button that opens it. */
  next?: NextLesson | null;
  title: string;
}) {
  return (
    <TaskBody className="items-center text-center">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 *:data-[slot=moment-header]:items-center">
        {cheer}
        <MomentHeader title={title} />
        <AnswerMarks finished={finished} />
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
