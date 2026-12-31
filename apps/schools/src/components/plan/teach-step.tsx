"use client";

import { BoardText } from "@zoonk/print/board-text";
import { KindPicture } from "../look/picture";
import { StepOwnLinks } from "./own-links";
import { type PlanContent, STEP_PICTURES } from "./plan-parts";
import { StepClock } from "./step-clock";

const PICTURE_SIZE = 224;

/**
 * One step in front of the class: what the wall shows, what to do in a sentence or two, and the time left. What to say
 * is a press away, so a glance is enough.
 */
export function TeachStep({
  at,
  content: { links, plan },
  language,
  since,
}: {
  at: number;
  content: PlanContent;
  language: string;
  since: number;
}) {
  const step = plan.steps[at];

  if (!step) {
    return null;
  }

  return (
    <article className="my-auto grid w-full items-center gap-6 lg:grid-cols-2 lg:gap-14" key={at}>
      <div className="bg-success/15 grid min-h-56 place-items-center overflow-hidden rounded-3xl p-6 lg:min-h-96">
        {step.board ? (
          <div
            className="w-full text-xl leading-8 font-medium lg:text-2xl lg:leading-10"
            lang={language}
          >
            <BoardText text={step.board} />
          </div>
        ) : (
          <KindPicture
            className="size-36 lg:size-56"
            kind={STEP_PICTURES[step.kind]}
            size={PICTURE_SIZE}
          />
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-3" lang={language}>
          <h1 className="text-3xl font-semibold tracking-tight text-pretty lg:text-4xl">
            {step.title}
          </h1>
          <p className="text-lg leading-7 text-pretty lg:text-xl lg:leading-8">{step.do}</p>
        </div>
        <StepClock minutes={step.minutes} since={since} />
        <StepOwnLinks links={links} step={at} />
      </div>
    </article>
  );
}
