"use client";

import { useAwake } from "@/camera/use-awake";
import { getAskPlanPath, getPlanPath } from "@/lib/school-paths";
import { type PlanPage } from "@zoonk/core/schools/teaching/get-plan";
import { type SeenPlan } from "@zoonk/core/schools/teaching/see-plan";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BoardText } from "@zoonk/print/board-text";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { formatClockTime } from "@zoonk/utils/date-format";
import { HandIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { OpenBoard } from "../room/open-board";
import { RoomBoardView } from "../room/room-board";
import { useBoardSender } from "../room/use-room-sync";
import { ActivityWords } from "./activity-words";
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
          <ActivityWords activity={plan.activity} students={seen.class.students} />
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

/** Giving a planned class one step at a time, with the class's board following what students may see. */
export function TeachClass(props: Props) {
  const { content, language, planVersionId, seen } = props;
  const t = useExtracted();
  const router = useRouter();
  const [at, setAt] = useState(0);
  const [code, setCode] = useState<string | null>(null);
  const [isBoardHere, setIsBoardHere] = useState(false);
  const { steps } = content.plan;
  const step = steps[at];
  const isLast = at === steps.length - 1;
  const { classSubjectId, className } = seen.class;

  useAwake(true);

  useBoardSender({
    classSubjectId,
    isOpen: code !== null,
    wish: { at, planId: planVersionId, sessionId: seen.id },
  });

  const actions = (
    <>
      <Button disabled={at === 0} onClick={() => setAt(at - 1)} size="xl" variant="outline">
        <TaskActionLabel>{t("Back")}</TaskActionLabel>
      </Button>
      <EnterButton onClick={() => (isLast ? router.push("/today") : setAt(at + 1))}>
        <TaskActionLabel>
          {isLast
            ? t({
                description: "[button] Leaves a finished lesson for the Today page.",
                message: "Done",
              })
            : t({
                description:
                  "[navigation-action] Goes to the next one of a list, a class or a lesson.",
                message: "Next",
              })}
        </TaskActionLabel>
      </EnterButton>
    </>
  );

  if (isBoardHere && step) {
    return (
      <RoomBoardView
        actions={actions}
        board={{
          answer: null,
          answered: 0,
          at,
          className,
          goal: null,
          length: steps.length,
          of: 0,
          question: null,
          race: null,
          screen: null,
          step: {
            board: step.board,
            language,
            minutes: step.minutes,
            say: step.say,
            title: step.title,
          },
          turn: 0,
          until: 0,
        }}
        exit={
          <Button
            aria-label={t("Leave the big screen")}
            onClick={() => setIsBoardHere(false)}
            size="icon-lg"
            variant="ghost"
          >
            <XIcon aria-hidden="true" />
          </Button>
        }
      />
    );
  }

  return (
    <TaskFrame
      exitHref={getPlanPath(seen.id)}
      footer={<TaskActions>{actions}</TaskActions>}
      headerEnd={
        <OpenBoard
          classSubjectId={classSubjectId}
          code={code}
          onCode={setCode}
          onHere={() => setIsBoardHere(true)}
        />
      }
      progress={{
        label: className,
        segments: steps.map((_, index) => {
          if (index === at) {
            return "current";
          }

          return index < at ? "done" : "ahead";
        }),
        value: ((at + 1) / steps.length) * 100,
      }}
    >
      <TeachStep {...props} at={at} />
    </TaskFrame>
  );
}
