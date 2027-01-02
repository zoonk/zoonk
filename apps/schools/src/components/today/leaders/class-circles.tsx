"use client";

import { getClassPath, getRollPath } from "@/lib/school-paths";
import { type SchoolDay } from "@zoonk/core/schools/today/see-school-day";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { ClassCircle } from "../../look/class-circle";
import { getClassDayState } from "../../look/class-day-state";
import { useHereWords } from "../../look/use-here-words";
import { useNow } from "../use-now";

/** Past so many, they're smaller, so a school of sixty is still one look. */
const MANY = 24;
const SIZE = { few: 60, many: 48 } as const;

/** Every class of the school as its circle: who's accounted for, who isn't, and who took no attendance yet. */
export function ClassCircles({
  day: { asOf, came, classes, day, today },
  mayTake,
}: {
  day: SchoolDay;
  /** Whether they may also take a class's attendance. */
  mayTake: boolean;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const sayHere = useHereWords();
  const now = useNow(asOf);

  if (!day || classes.length === 0) {
    return null;
  }

  const isToday = day === today;
  const isMany = classes.length > MANY;

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {t({ description: "The groups of students a school teaches.", message: "Classes" })}
        </PageSectionTitle>
        <PageSectionDetail>
          {isToday
            ? came && sayHere({ ...came, isSoFar: classes.some((one) => one.came === null) })
            : formatIsoDate({ isoDate: day, locale, today, weekday: true })}
        </PageSectionDetail>
      </PageSectionHeader>
      <ul
        className={
          isMany
            ? "grid grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-y-3"
            : "grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-y-4"
        }
        data-slot="class-circles"
      >
        {classes.map((one) => {
          // On a day without classes the circles say nothing.
          const state = isToday ? getClassDayState({ now, schoolClass: one }) : "plain";
          const slot = one.untaken[0]?.slot;

          return (
            <li className="grid place-items-center" key={one.id}>
              <LearnLink
                className="focus-visible:ring-ring/50 press rounded-full outline-none focus-visible:ring-[3px]"
                href={
                  state === "untaken" && mayTake
                    ? getRollPath({ classId: one.id, day, slot })
                    : getClassPath(one.id)
                }
              >
                <ClassCircle
                  name={one.name}
                  needed={isToday ? one.unexplained : 0}
                  size={isMany ? SIZE.many : SIZE.few}
                  state={state}
                />
              </LearnLink>
            </li>
          );
        })}
      </ul>
    </PageSection>
  );
}
