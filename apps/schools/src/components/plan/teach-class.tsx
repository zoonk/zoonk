"use client";

import { getAskPlanPath, getPlanPath } from "@/lib/school-paths";
import { type PlanPage } from "@zoonk/core/schools/teaching/get-plan";
import { type SeenPlan } from "@zoonk/core/schools/teaching/see-plan";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BoardText } from "@zoonk/print/board-text";
import { buttonVariants } from "@zoonk/ui/components/button";
import { formatClockTime } from "@zoonk/utils/date-format";
import { HandIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ClassSteps } from "../room/class-steps";
import { MaterialActivity } from "./material-activity";
import { StepOwnLinks } from "./own-links";
import { listStarts } from "./print-class";
import { findRoomChange } from "./step-list";

type Props = {
  content: NonNullable<PlanPage["content"]>;
  language: string;
  planVersionId: string;
  seen: SeenPlan;
};

/** What the teacher reads in front of the class: what to do, what to say, and what to look for. */
function TeachStep({ at, content, language, seen }: Props & { at: number }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { plan } = content;
  const step = plan.steps[at];
  const ends = listStarts({ starts: seen.starts, steps: plan.steps })[at + 1] ?? seen.ends;
  const change = findRoomChange({ index: at, plan, room: seen.class.room });

  if (!step) {
    return null;
  }

  return (
    <article className="flex flex-col gap-6" key={at}>
      <header className="flex items-start justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight text-pretty" lang={language}>
          {step.title}
        </h1>
        <span className="text-muted-foreground flex shrink-0 flex-col items-end font-mono text-sm leading-6 tabular-nums">
          {t("{minutes, number} min", { minutes: step.minutes })}
          {ends && (
            <span className="text-xs">
              {t({
                description: "[hour] The time a part of a class ends, such as until 9:05.",
                message: "until {time}",
                values: { time: formatClockTime({ locale, time: ends }) },
              })}
            </span>
          )}
        </span>
      </header>
      <div className="flex flex-col gap-6" lang={language}>
        <p className="text-base leading-7">{step.do}</p>
        {step.say && (
          <p className="text-xl leading-8 font-medium text-pretty">
            <q>{step.say}</q>
          </p>
        )}
        {step.board && (
          <div className="bg-muted/60 rounded-xl p-4 text-base leading-7">
            <BoardText text={step.board} />
          </div>
        )}
        {change && <p className="text-base leading-7">{change}</p>}
        <p className="text-muted-foreground text-base leading-7">{step.watch}</p>
        {step.kind === "activity" && (
          <MaterialActivity
            activity={plan.activity}
            language={language}
            students={seen.class.students}
          />
        )}
      </div>
      <StepOwnLinks links={content.links} step={at} />
      {step.kind === "check" && content.hasCheck && (
        <LearnLink
          className={buttonVariants({ size: "lg", variant: "outline" })}
          href={getAskPlanPath({
            classId: seen.class.classId,
            planId: seen.id,
            subjectId: seen.class.classSubjectId,
          })}
        >
          <HandIcon aria-hidden="true" data-icon="inline-start" />
          {t({ description: "A teacher asks the whole class at once.", message: "Ask everyone" })}
        </LearnLink>
      )}
    </article>
  );
}

/** Giving a planned class one step at a time. */
export function TeachClass(props: Props) {
  const { content, language, planVersionId, seen } = props;
  const [at, setAt] = useState(0);
  const { steps } = content.plan;
  const step = steps[at];
  const { classSubjectId, className } = seen.class;

  return (
    <ClassSteps
      at={at}
      board={{
        beat: 0,
        screen: null,
        step: step
          ? { board: step.board, language, minutes: step.minutes, say: step.say, title: step.title }
          : null,
      }}
      className={className}
      classSubjectId={classSubjectId}
      doneHref="/today"
      exitHref={getPlanPath(seen.id)}
      label={className}
      length={steps.length}
      onAt={setAt}
      wish={{ at, planId: planVersionId, sessionId: seen.id }}
    >
      <TeachStep {...props} at={at} />
    </ClassSteps>
  );
}
