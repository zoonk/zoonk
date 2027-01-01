"use client";

import { getClassPath } from "@/lib/school-paths";
import { type SchoolDay } from "@zoonk/core/schools/today/see-school-day";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PictureCards } from "@zoonk/learn/_components/picture-card";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ClassCard, isNameCut } from "../look/class-card";
import { type CircleState, ClassCircle } from "../look/class-circle";
import { useNow } from "../today/use-now";

export type GradeOfClasses = {
  classes: readonly { id: string; name: string; teachers: string }[];
  key: string;
  name: string;
};

/** As many as somebody finds one in at a glance. With more, the grades narrow them. */
const EASY_TO_SEE = 20;

type DayOfClass = SchoolDay["classes"][number];

/** Taken with everybody here, taken with somebody away, or late to be taken. */
function getState({ day, now }: { day: DayOfClass | undefined; now: number }): CircleState {
  if (day?.untaken.some(({ lateAt }) => Date.parse(lateAt) <= now)) {
    return "untaken";
  }

  return day?.came && day.missing.length === 0 ? "accounted" : "plain";
}

function GradeFilter({
  grades,
  onPick,
  picked,
}: {
  grades: readonly GradeOfClasses[];
  onPick: (key: string) => void;
  picked: string;
}) {
  const t = useExtracted();

  return (
    <fieldset className="-my-1 flex flex-wrap gap-2 py-1">
      <legend className="sr-only">{t("Grade")}</legend>
      {grades.map(({ key, name }) => (
        <button
          aria-label={name}
          aria-pressed={key === picked}
          className="focus-visible:ring-ring/50 press rounded-full outline-none focus-visible:ring-[3px]"
          key={key}
          onClick={() => onPick(key)}
          type="button"
        >
          <ClassCircle isNamed name={name} state={key === picked ? "picked" : "plain"} />
        </button>
      ))}
    </fieldset>
  );
}

/** Every class of a school, by grade: who has it and how many are here. */
export function SchoolClasses({
  day,
  grades,
}: {
  /** Null for whoever doesn't see attendance. */
  day: Pick<SchoolDay, "asOf" | "classes" | "day" | "today"> | null;
  grades: readonly GradeOfClasses[];
}) {
  const t = useExtracted();
  const now = useNow(day?.asOf ?? "");
  const [picked, setPicked] = useState(grades[0]?.key ?? "");
  const isLong = grades.flatMap(({ classes }) => classes).length > EASY_TO_SEE;
  const shown = isLong ? grades.filter(({ key }) => key === picked) : grades;
  // On a day without school the circles say nothing.
  const isToday = day !== null && day.day === day.today;

  return (
    <div className="flex flex-col gap-8">
      {isLong && <GradeFilter grades={grades} onPick={setPicked} picked={picked} />}
      {shown.map(({ classes, key, name }) => (
        <PageSection key={key}>
          {name && <PageSectionTitle>{name}</PageSectionTitle>}
          <PictureCards>
            {classes.map((one) => {
              const own = isToday ? day.classes.find(({ id }) => id === one.id) : undefined;

              return (
                <ClassCard
                  about={one.teachers}
                  circle={{ state: getState({ day: own, now }) }}
                  key={one.id}
                  name={one.name}
                  open={{ href: getClassPath(one.id) }}
                >
                  {own?.came
                    ? t({
                        description: "How many students are here, of how many in the class.",
                        message: "{here, number} of {of, number} here",
                        values: own.came,
                      })
                    : isNameCut(one.name) && one.teachers}
                </ClassCard>
              );
            })}
          </PictureCards>
        </PageSection>
      ))}
    </div>
  );
}
