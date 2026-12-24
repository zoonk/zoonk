"use client";

import { type PlanPage } from "@zoonk/core/schools/teaching/get-plan";
import { type PlanClass } from "@zoonk/core/schools/teaching/see-plan";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ClassPlan, type ClassPlanWords } from "@zoonk/print/documents/class-plan";
import { formatClockTime } from "@zoonk/utils/date-format";
import { getPaper } from "@zoonk/utils/paper-size";
import { useExtracted } from "next-intl";
import { SheetPages } from "./sheet-pages";
import { findRoomChange } from "./step-list";
import { useClassSets, useGroupsLine } from "./use-class-sets";

type Content = NonNullable<PlanPage["content"]>;

function usePlanWords(): ClassPlanWords {
  const t = useExtracted();

  return {
    ahead: t({ description: "Students who finish before the others.", message: "Done early" }),
    ask: t({ description: "What a teacher asks a student.", message: "Ask" }),
    before: t("Before class"),
    behind: t("If it’s hard"),
    board: t({ description: "The classroom's chalkboard.", message: "On the board" }),
    bring: t({ description: "[verb] What a teacher takes to class.", message: "Bring" }),
    careful: t({ description: "What to be careful with in an activity.", message: "Careful" }),
    check: t("Quick check"),
    mistakes: t("Likely mistakes"),
    theySay: t({ description: "What students who got it answer.", message: "They say" }),
    trouble: t("If it goes wrong"),
    watch: t({
      description: "What a teacher sees that says students got it.",
      message: "Look for",
    }),
  };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toClock(minutes: number): string {
  return `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
}

/** When each step starts, from when the class does. */
export function listStarts({
  starts,
  steps,
}: {
  starts: string | null;
  steps: readonly { minutes: number }[];
}): (string | null)[] {
  if (starts === null) {
    return steps.map(() => null);
  }

  const [hours = 0, minutes = 0] = starts.split(":").map(Number);

  return steps.map((_, index) =>
    toClock(steps.slice(0, index).reduce((sum, step) => sum + step.minutes, hours * 60 + minutes)),
  );
}

/** Everything a class needs on paper: one sheet for the teacher, the students' page and its answers. */
export function ClassPages({
  content,
  details,
  language,
  schoolClass: { place, room, school, students },
  starts,
  title,
}: {
  content: Content;
  details: string[];
  language: string;
  schoolClass: PlanClass;
  starts: string | null;
  title: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const words = usePlanWords();
  const times = listStarts({ starts, steps: content.plan.steps });
  const sets = useClassSets({ plan: content.plan, students });
  const groups = useGroupsLine({ groupSize: content.plan.activity.groupSize, students });

  return (
    <>
      <ClassPlan
        bring={sets.map(({ count, name, things }) => ({
          name:
            count === null
              ? name
              : t({
                  description:
                    "Who some things are for and how many to bring, on paper: “For each pair × 13”.",
                  message: "{who} × {count, number}",
                  values: { count, who: name },
                }),
          things,
        }))}
        check={content.hasCheck ? content.check : []}
        details={details}
        groups={groups}
        icons={content.icons}
        id="class-plan"
        lang={language}
        paper={getPaper(place)}
        plan={content.plan}
        school={school}
        steps={content.plan.steps.map((step, index) => {
          const time = times[index];

          return {
            ...step,
            change: findRoomChange({ index, plan: content.plan, room }),
            length: t("{minutes, number} min", { minutes: step.minutes }),
            time: time ? formatClockTime({ locale, time }) : null,
          };
        })}
        title={title}
        words={words}
      />
      {content.hasWorksheet && (
        <SheetPages
          content={content}
          details={details}
          language={language}
          place={place}
          school={school}
        />
      )}
    </>
  );
}
