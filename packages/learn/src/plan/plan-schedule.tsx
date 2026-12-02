"use client";

import { isWeekend } from "@zoonk/core/plans/planner/week-shape";
import { cn } from "@zoonk/ui/lib/utils";
import { WEEKDAYS_FROM_MONDAY } from "@zoonk/utils/calendar-day";
import { SofaIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";
import { DailyTimePicker, TimeSelect } from "../_components/daily-time-picker";
import { ListGroup } from "../_components/list-group";
import { TimeAnswer } from "../_components/time-answer";
import { WeekdayGrid, WeekdayToggle } from "../_components/weekday-toggle";
import { WeekendTime, getMissingDays } from "../_components/weekend-time";
import { getSuggestedMinutes, getTimeLine } from "../_utils/time-answer";
import { RequestScope } from "./layout-shared";
import { usePlanScreen, useSubjectsTakenOut } from "./plan-context";
import { MoveDateSwitch, useCanMoveDate } from "./plan-coverage";
import { PlanDate } from "./plan-date";
import { getEditorSectionId } from "./plan-editor-sections";
import { ChooseFocus, useCanChooseFocus } from "./plan-focus";
import { FullCourseSwitch, useFullCourse } from "./plan-full-course";
import { StudyEverything } from "./study-everything";
import { usePlanChange } from "./use-plan-change";
import { useTappedChoice } from "./use-tapped-choice";
import { useTimeToCover } from "./use-time-to-cover";

/** Asked when the editor opens, never on loading the page: it plans the goal at many times. */
function useTimeAnswer(dated: boolean) {
  const { answered, find, state } = useTimeToCover();
  const ask = useEffectEvent(() => void find());

  useEffect(() => {
    if (dated && state.status === "idle") {
      ask();
    }
  }, [dated, state.status]);

  return {
    answered,
    failed: state.status === "failed" || state.status === "building",
    retry: () => void find(),
  };
}

/**
 * While the schedule's change saves, its place says the plan is updating: the suggestion shown
 * may be for days no longer picked.
 */
function DailyCoverage({
  answer,
  minutes,
  onMoving,
  onUseTime,
  planChange,
}: {
  answer: ReturnType<typeof useTimeAnswer>;
  minutes: number;
  onMoving: (moving: boolean) => void;
  onUseTime: (minutes: number) => void;
  planChange: PlanChange;
}) {
  const t = useExtracted();
  const { goal, plan } = usePlanScreen();
  const pending = planChange.isPending;
  const canChooseFocus = useCanChooseFocus();
  const canMoveDate = useCanMoveDate();
  const subjectsTakenOut = useSubjectsTakenOut();
  const { feasibility, schedule } = plan;

  if (!feasibility?.deadline || !schedule.targetDate) {
    return null;
  }

  const date = {
    estimated: schedule.targetDateEstimated,
    isoDate: schedule.targetDate,
    namedMonth: schedule.targetDateNamedMonth,
  };

  const line = getTimeLine({
    advice: null,
    askFailed: false,
    dated: true,
    findFailed: answer.failed,
    found: answer.answered,
    hasDays: true,
    minutes,
  });

  return (
    <div aria-busy={pending} className="grid text-sm">
      {pending && (
        <p aria-live="polite" className="text-muted-foreground col-start-1 row-start-1">
          {t("Working out the time your goal needs…")}
        </p>
      )}

      <div
        className={cn(
          "[&_button]:min-h-control col-start-1 row-start-1 flex flex-col gap-2 *:min-h-0",
          pending && "invisible",
        )}
      >
        <TimeAnswer
          date={date}
          exam={goal.kind === "exam"}
          line={line}
          minutes={minutes}
          onRetry={answer.retry}
          onUseOffer={onUseTime}
          subjectsTakenOut={subjectsTakenOut}
        />

        <div className="flex flex-wrap items-center gap-2 empty:hidden">
          {canMoveDate && <MoveDateSwitch onMoving={onMoving} planChange={planChange} />}
          {canChooseFocus && <ChooseFocus />}
        </div>
      </div>
    </div>
  );
}

type PlanChange = ReturnType<typeof usePlanChange>;

function useWeekShape() {
  const { plan } = usePlanScreen();
  return plan.schedule.shape;
}

function DailyMinutes({
  moving,
  onMoving,
  planChange,
  weekendOn,
}: {
  moving: boolean;
  onMoving: (moving: boolean) => void;
  planChange: PlanChange;
  weekendOn: boolean;
}) {
  const { change } = planChange;
  const isPending = planChange.isPending || moving;
  const t = useExtracted();
  const { plan } = usePlanScreen();
  const shape = useWeekShape();
  const current = shape.weekdays;
  const time = useTappedChoice(current);
  const answer = useTimeAnswer(plan.schedule.targetDate !== null);

  const setMinutes = (minutes: number) => {
    if (isPending || minutes === current) {
      return;
    }

    void change(
      [
        weekendOn && shape.canDiffer
          ? { kind: "setWeekdayMinutes", minutes, weekdays: shape.weekdayDays }
          : { kind: "setDailyMinutes", minutes },
      ],
      time.pick(minutes),
    );
  };

  return (
    <div className="flex flex-col gap-2" id={getEditorSectionId("time")}>
      <DailyTimePicker
        disabled={isPending}
        label={t("Daily study time")}
        minutes={time.shown}
        onChange={setMinutes}
        saves
        stepper
        suggested={getSuggestedMinutes(answer.answered)}
      />

      <DailyCoverage
        answer={answer}
        minutes={current}
        onMoving={onMoving}
        onUseTime={setMinutes}
        planChange={planChange}
      />
    </div>
  );
}

function StudyDays({ planChange: { change, isPending } }: { planChange: PlanChange }) {
  const t = useExtracted();
  const { plan } = usePlanScreen();
  const { weekdayMinutes } = plan.schedule;
  const shape = useWeekShape();
  const tapped = useTappedChoice<{ studies: boolean; weekday: number } | null>(null);

  const minutesFor = (weekday: number) =>
    shape.weekend !== null && isWeekend(weekday) ? shape.weekend : shape.weekdays;

  const weekdays = WEEKDAYS_FROM_MONDAY.map((weekday) => ({
    studies: (weekdayMinutes[weekday] ?? 0) > 0,
    weekday,
  }));

  const studyCount = weekdays.filter((day) => day.studies).length;

  return (
    <fieldset className="flex min-w-0 flex-col gap-2" id={getEditorSectionId("days")}>
      <legend className="sr-only">{t("Study days")}</legend>
      <WeekdayGrid>
        {weekdays.map((day) => (
          <WeekdayToggle
            // The last study day can't be turned off: a plan needs at least one.
            disabled={isPending || (day.studies && studyCount === 1)}
            focusableWhenDisabled
            key={day.weekday}
            onPressedChange={(pressed) =>
              change(
                [
                  {
                    kind: "setWeekdayMinutes",
                    minutes: pressed ? minutesFor(day.weekday) : 0,
                    weekdays: [day.weekday],
                  },
                ],
                tapped.pick({ studies: pressed, weekday: day.weekday }),
              )
            }
            pressed={tapped.shown?.weekday === day.weekday ? tapped.shown.studies : day.studies}
            weekday={day.weekday}
          />
        ))}
      </WeekdayGrid>
    </fieldset>
  );
}

function WeekendMinutes({
  checked,
  onCheckedChange,
  planChange: { change, isPending },
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  planChange: PlanChange;
}) {
  const shape = useWeekShape();
  const current = shape.weekend ?? shape.weekdays;
  const weekend = useTappedChoice(current);

  const setWeekend = (minutes: number) =>
    change(
      [{ kind: "setWeekdayMinutes", minutes, weekdays: shape.weekendDays }],
      weekend.pick(minutes),
    );

  return (
    <WeekendTime
      checked={checked}
      className="text-sm font-medium"
      icon={<SofaIcon />}
      missing={getMissingDays([...shape.weekdayDays, ...shape.weekendDays])}
      // Switched off, the weekend takes the weekdays' time: wait for a change still saving, so it
      // takes the time that change sets rather than the one before it.
      readOnly={isPending}
      onCheckedChange={(next) => {
        onCheckedChange(next);

        if (!next && shape.weekend !== null) {
          void setWeekend(shape.weekdays);
        }
      }}
    >
      {(label) => (
        <TimeSelect
          disabled={isPending}
          label={label}
          onChange={(minutes) => void setWeekend(minutes)}
          saves
          value={weekend.shown}
        />
      )}
    </WeekendTime>
  );
}

export function PlanSchedule() {
  const shape = useWeekShape();
  const course = useFullCourse();
  const planChange = usePlanChange();
  const [weekendChoice, setWeekendChoice] = useState<boolean | null>(null);
  const weekendOn = weekendChoice ?? shape.weekend !== null;
  const [moving, setMoving] = useState(false);
  const schedule = { ...planChange, isPending: planChange.isPending || moving };

  return (
    <>
      <DailyMinutes
        moving={moving}
        onMoving={setMoving}
        planChange={planChange}
        weekendOn={weekendOn}
      />
      <StudyDays planChange={schedule} />
      <ListGroup>
        <div id={getEditorSectionId("date")}>
          <RequestScope name="date">
            <PlanDate />
          </RequestScope>
        </div>
        <WeekendMinutes
          checked={weekendOn}
          onCheckedChange={setWeekendChoice}
          planChange={schedule}
        />
      </ListGroup>
      {course && !course.isExam && <StudyEverything course={course} />}
      <FullCourseSwitch />
    </>
  );
}
