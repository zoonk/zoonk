"use client";

import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { ClassCircle } from "../look/class-circle";
import { FinishAnswers, FinishRest, useFinishTitle } from "../today/finish-question";
import { type Finish, useFinish } from "../today/use-finish";

const CIRCLE_SIZE = 96;

/** Whether the class got through it, with a note and photos of the board before leaving. */
export function ClassEnd({
  className,
  exitHref,
  meeting,
  onSaid,
  takesPhotos,
  title,
}: {
  className: string;
  exitHref: string;
  meeting: { classSubjectId: string; day: string; sessionSlot: number };
  onSaid: (answer: Finish) => void;
  /** Somebody who was away would see what was on the board. */
  takesPhotos: boolean;
  /** What the class was about. */
  title: string;
}) {
  const askFinish = useFinishTitle();
  const finish = useFinish({ meeting, onSaid });

  return (
    <TaskFrame exitHref={exitHref}>
      <div className="m-auto flex w-full max-w-md flex-col items-center gap-8 text-center">
        <div className="flex flex-col items-center gap-4">
          <ClassCircle name={className} size={CIRCLE_SIZE} />
          <div className="flex flex-col gap-1">
            <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">
              {askFinish({ className, isPlanned: true })}
            </h1>
            <p className="text-muted-foreground text-base">{title}</p>
          </div>
        </div>
        <div className="flex w-full flex-col items-center gap-4">
          <div className="grid w-full grid-cols-2 gap-3">
            <FinishAnswers finish={finish} isPlanned />
          </div>
          <FinishRest finish={finish} isPlanned takesPhotos={takesPhotos} />
        </div>
      </div>
    </TaskFrame>
  );
}
