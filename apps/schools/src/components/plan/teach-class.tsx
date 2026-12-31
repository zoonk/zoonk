"use client";

import { getAskPlanPath, getHomeworkPath, getPlanPath } from "@/lib/school-paths";
import { type SeenPlan } from "@zoonk/core/schools/teaching/see-plan";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { MegaphoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { SchoolLink } from "../app/school-link";
import { ClassSteps } from "../room/class-steps";
import { ClassEnd } from "./class-end";
import { type PlanContent, STEP_PICTURES, findRoomChange } from "./plan-parts";
import { PlanSheet } from "./plan-sheet";
import { StepWords } from "./step-words";
import { TeachStep } from "./teach-step";

const SECOND_MS = 1000;
const toSeconds = () => Math.floor(Date.now() / SECOND_MS);

/** What to say on a step, what to look for and how the activity goes. */
function WhatToSay({
  at,
  content: { plan },
  language,
  onClose,
  seen,
}: {
  at: number;
  content: PlanContent;
  language: string;
  onClose: () => void;
  seen: SeenPlan;
}) {
  const step = plan.steps[at];
  const { room, students } = seen.class;

  return (
    step && (
      <PlanSheet
        kind={STEP_PICTURES[step.kind]}
        onClose={onClose}
        title={<span lang={language}>{step.title}</span>}
      >
        <StepWords
          activity={plan.activity}
          change={findRoomChange({ index: at, plan, room })}
          isTeaching
          language={language}
          step={step}
          students={students}
        />
      </PlanSheet>
    )
  );
}

/** Giving a planned class one step at a time, and then whether it got through it and what goes home. */
export function TeachClass({
  content,
  language,
  planVersionId,
  seen,
  title,
}: {
  content: PlanContent;
  language: string;
  planVersionId: string;
  seen: SeenPlan;
  title: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const [at, setAt] = useState(0);
  /** When each step first came up, so going back to one doesn't give it its time again. */
  const [since, setSince] = useState<readonly number[]>(() => [toSeconds()]);
  const [isOver, setIsOver] = useState(false);
  const [isSaying, setIsSaying] = useState(false);
  const { steps } = content.plan;
  const step = steps[at];
  const { classId, classSubjectId, className, today } = seen.class;
  const exitHref = getPlanPath(seen.id);

  if (isOver) {
    return (
      <ClassEnd
        className={className}
        exitHref={exitHref}
        meeting={{ classSubjectId, day: seen.day, sessionSlot: seen.slot }}
        onSaid={(answer) => {
          if (answer === "noClass") {
            router.push("/today");
          } else {
            router.push(getHomeworkPath({ classId, subjectId: classSubjectId }));
          }
        }}
        takesPhotos={seen.class.letsStudentsIn}
        title={title}
      />
    );
  }

  return (
    <>
      <ClassSteps
        at={at}
        board={{
          beat: 0,
          screen: null,
          step: step
            ? {
                board: step.board,
                language,
                minutes: step.minutes,
                say: step.say,
                title: step.title,
              }
            : null,
        }}
        className={className}
        classSubjectId={classSubjectId}
        exitHref={exitHref}
        label={className}
        length={steps.length}
        onAt={(next) => {
          setAt(next);
          setSince((before) => (before[next] ? before : [...before, toSeconds()]));
        }}
        // Gone through before its day, there's nothing to say of how it went.
        onDone={() => {
          if (seen.day > today) {
            router.push(exitHref);
          } else {
            setIsOver(true);
          }
        }}
        secondary={
          <>
            <Button onClick={() => setIsSaying(true)} size="xl" variant="outline">
              {t({
                description: "[button] Opens what a teacher says and looks for on a step.",
                message: "What to say",
              })}
            </Button>
            {step?.kind === "check" && content.hasCheck && (
              <SchoolLink
                className={buttonVariants({ size: "xl", variant: "outline" })}
                href={getAskPlanPath({ classId, planId: seen.id, subjectId: classSubjectId })}
              >
                <MegaphoneIcon aria-hidden="true" data-icon="inline-start" />
                {t({
                  description: "A teacher asks the whole class at once.",
                  message: "Ask the class",
                })}
              </SchoolLink>
            )}
          </>
        }
        wish={{ at, planId: planVersionId, sessionId: seen.id }}
      >
        <TeachStep at={at} content={content} language={language} since={since[at] ?? toSeconds()} />
      </ClassSteps>
      {isSaying && (
        <WhatToSay
          at={at}
          content={content}
          language={language}
          onClose={() => setIsSaying(false)}
          seen={seen}
        />
      )}
    </>
  );
}
