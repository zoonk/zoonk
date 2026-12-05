"use client";

import { getExamDocument } from "@zoonk/core/exams/exam-document";
import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { type LanguageAim, type LanguageAimView } from "@zoonk/core/language/aims/language-aims";
import { type PlanReadiness } from "@zoonk/core/plans/time-advice-contract";
import { type OnboardingAnswerInput } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { Button } from "@zoonk/ui/components/button";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { DailyTimePicker } from "../../_components/daily-time-picker";
import { type FinishForecast, PickedTimeFinish } from "../../_components/finish-readout";
import { type GoalDate, TimeAnswer } from "../../_components/time-answer";
import { getSuggestedMinutes } from "../../_utils/time-answer";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { type GenerationFirstLesson, type GenerationRun } from "../../generation/generation-run";
import { getAimAhead } from "../../language-aim/aim-ahead";
import { type OnboardingActions } from "../onboarding-actions";
import { OnboardingQuestionShown } from "../onboarding-clock";
import { PlanReceipt } from "../plan-receipt";
import { type LibraryCourseLink, PlanWait } from "./plan-wait";
import { ScheduleAim } from "./schedule-aim";
import { type GoalsTogether, toPickedMinutes, waitsToSave } from "./schedule-time";
import { StepForm } from "./step-form";
import { EVERY_DAY, WeekdayToggles, WeekendMinutes } from "./study-week";
import {
  type Schedule,
  type ScheduleActions,
  type ScheduleDraft,
  useSchedule,
} from "./use-schedule";
import {
  WAITING_RUN,
  getNoticeStop,
  getPlanWait,
  getWaitRun,
  isPlanMade,
  isRunStopped,
} from "./wait-run";

function getGoalDate(schedule: Schedule): GoalDate | null {
  const shown = schedule.found.found ?? schedule.found.last;

  return schedule.dated && shown?.targetDate
    ? { isoDate: shown.targetDate, namedMonth: shown.targetDateNamedMonth }
    : null;
}

function getScheduleAnswer(schedule: Schedule): OnboardingAnswerInput | null {
  const { days, weekend } = schedule.week;

  if (schedule.minutes === null) {
    return null;
  }

  return {
    dailyMinutes: schedule.minutes,
    question: "schedule",
    studyDays: days.length === EVERY_DAY.length ? undefined : days,
    timeZone: getLocalTimeZone(),
    weekendMinutes: weekend ?? undefined,
  };
}

function DateLinkLabel({ dated, exam }: { dated: boolean; exam: boolean }) {
  const t = useExtracted();

  if (exam) {
    return t("Change exam date");
  }

  return dated ? t("Change end date") : t("Set end date");
}

function getForecast(schedule: Schedule): FinishForecast | null {
  const { line } = schedule.shown;
  return line.kind === "finish" ? line.forecast : null;
}

function ScheduleTime({ aim, schedule }: { aim: string | null; schedule: Schedule }) {
  const t = useExtracted();
  const { found, minutes, setPicked } = schedule;

  return (
    <>
      <OnboardingQuestionShown step="schedule" />

      <DailyTimePicker
        aside={
          schedule.dated ? null : (
            <PickedTimeFinish
              aim={aim}
              forecast={getForecast(schedule)}
              updating={schedule.shown.updating}
            />
          )
        }
        label={t("Time a day")}
        minutes={minutes}
        onChange={(next) =>
          setPicked(
            toPickedMinutes({
              first: found.first,
              found: found.found ?? found.last,
              minutes: next,
            }),
          )
        }
        stale={schedule.stale}
        suggested={getSuggestedMinutes(found.found)}
      />
    </>
  );
}

/** What the time and days picked get the learner, last, so its changing length moves nothing. */
function ScheduleAnswer({ exam, schedule }: { exam: boolean; schedule: Schedule }) {
  const { found, minutes, setPicked, shown } = schedule;

  return (
    <TimeAnswer
      date={getGoalDate(schedule)}
      exam={exam}
      line={shown.line}
      minutes={minutes}
      onRetry={found.failed ? found.covering.restart : schedule.timeAdvice.restart}
      onUseOffer={(offer) =>
        setPicked(toPickedMinutes({ first: found.first, found: found.found, minutes: offer }))
      }
      split={schedule.split}
      updating={shown.updating}
    />
  );
}

function ScheduleWeek({ minutes, week }: { minutes: number; week: Schedule["week"] }) {
  return (
    <div className="flex flex-col gap-3">
      <WeekdayToggles days={week.days} onChange={week.setDays} />

      <WeekendMinutes
        checked={week.weekendOn}
        missing={week.missingDays}
        minutes={week.weekendPicked ?? minutes}
        onChange={week.setWeekendPicked}
        onCheckedChange={week.setWeekendOn}
      />
    </div>
  );
}

export function ScheduleStep({
  buddy,
  dated,
  draft,
  exam = false,
  findTimeToCover,
  firstLesson,
  getTimeAdvice,
  goal,
  languageAim,
  lessonHref,
  library,
  onAnswer,
  onChangeAim,
  onChangeDate,
  pending,
  planReadiness,
  readWarmUp,
  recommendedMinutes,
  run,
  startsOnRecommended,
  together,
}: ScheduleActions & {
  buddy?: LearnBuddy | null;
  dated: boolean;
  draft: ScheduleDraft | null;
  exam?: boolean;
  firstLesson: GenerationFirstLesson | null;
  goal: GoalView;
  languageAim: LanguageAimView | null;
  lessonHref: (lessonId: string) => string;
  library: LibraryCourseLink | null;
  onAnswer: (input: OnboardingAnswerInput) => void;
  onChangeAim: (aim: LanguageAim) => Promise<boolean>;
  onChangeDate: (draft: ScheduleDraft) => void;
  pending: boolean;
  planReadiness: PlanReadiness;
  readWarmUp: OnboardingActions["readWarmUp"];
  recommendedMinutes: number;
  run: GenerationRun | null;
  startsOnRecommended: boolean;
  together: GoalsTogether;
}) {
  const t = useExtracted();

  const aim = getAimAhead(languageAim);

  const schedule = useSchedule({
    actions: { findTimeToCover, getTimeAdvice },
    aim: languageAim?.aim ?? null,
    dated,
    draft,
    goal,
    paused: isRunStopped(run),
    planMade: isPlanMade(run),
    recommendedMinutes,
    startsOnRecommended,
    together,
  });

  const wait = getPlanWait({ gate: schedule.gate, opened: planReadiness, run });

  return (
    <PlanWait
      buddy={buddy}
      firstLesson={firstLesson}
      lessonHref={lessonHref}
      library={library}
      next="timeQuestion"
      notice={{
        document: getExamDocument(goal),
        lastNotice: false,
        stopped: getNoticeStop({ poll: schedule.gate, run }),
      }}
      readWarmUp={readWarmUp}
      run={getWaitRun({ poll: schedule.gate, run: run ?? WAITING_RUN })}
      wait={wait}
    >
      <StepForm
        canContinue={schedule.week.days.length > 0 && schedule.minutes !== null}
        onContinue={() => {
          const answer = getScheduleAnswer(schedule);

          if (answer) {
            onAnswer(answer);
          }
        }}
        pending={pending || waitsToSave({ line: schedule.line, picked: schedule.picked })}
        rail={<PlanReceipt goal={goal} />}
        title={t("How much time can you study each day?")}
      >
        <ScheduleTime aim={aim} schedule={schedule} />
        <ScheduleWeek minutes={schedule.minutes ?? recommendedMinutes} week={schedule.week} />
        <ScheduleAim
          forecast={getForecast(schedule)}
          languageAim={languageAim}
          onChangeAim={onChangeAim}
          readEnd={schedule.readAimEnd}
        />
        <Button
          className="self-start"
          disabled={pending}
          focusableWhenDisabled
          onClick={() => onChangeDate(schedule.draft)}
          type="button"
          variant="link"
        >
          <DateLinkLabel dated={schedule.dated} exam={exam} />
        </Button>
        <ScheduleAnswer exam={exam} schedule={schedule} />
      </StepForm>
    </PlanWait>
  );
}
