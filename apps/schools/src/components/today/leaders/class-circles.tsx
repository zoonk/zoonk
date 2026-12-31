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
import { type CircleState, ClassCircle } from "../../look/class-circle";
import { useNow } from "../use-now";

type ClassDay = SchoolDay["classes"][number];

/** Past so many, they're smaller, so a school of sixty is still one look. */
const MANY = 24;
const SIZE = { few: 60, many: 48 } as const;

/** What a class's circle says, for whoever runs the school. On a day without classes it says nothing. */
export function getCircleState({
  isToday,
  now,
  schoolClass: { came, unexplained, untaken },
}: {
  isToday: boolean;
  now: number;
  schoolClass: ClassDay;
}): CircleState {
  if (!isToday) {
    return "plain";
  }

  if (untaken.some(({ lateAt }) => Date.parse(lateAt) <= now)) {
    return "untaken";
  }

  return came && unexplained === 0 ? "accounted" : "plain";
}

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
            ? came &&
              t({
                description: "How many students are at school today, of how many were expected.",
                message: "{here, number} of {of, number} here",
                values: came,
              })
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
          const state = getCircleState({ isToday, now, schoolClass: one });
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
