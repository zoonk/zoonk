"use client";

import { DayRoad } from "@/components/look/day-road";
import { WaitingCards } from "@/components/look/waiting-cards";
import { ClassCover } from "@/components/today/day-cover";
import { useRoad } from "@/components/today/use-road";
import { useWaitingThings } from "@/components/today/use-waiting-things";
import { type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { useExtracted } from "next-intl";
import { toPicture } from "./lesson-picture";
import { SchoolApp, SchoolRoot } from "./school-app";
import { CLASS_ID, CLASS_NAME, TODAY, toId, useCast } from "./school-data";

const NOW = Date.parse(`${TODAY}T09:20:00.000Z`);
const TO_CHECK = 7;
const nothing = () => null;

const HOURS = [
  { ends: "08:50", id: toId(7), name: "7B", starts: "08:00", taken: { here: 25, of: 26 } },
  { ends: "10:00", id: CLASS_ID, name: CLASS_NAME, starts: "09:10", taken: { here: 22, of: 24 } },
  { ends: "11:20", id: toId(8), name: "8A", starts: "10:30", taken: null },
] as const;

function toMeeting({
  hour: { ends, id, name, starts, taken },
  title,
}: {
  hour: (typeof HOURS)[number];
  title: string;
}): TodayMeeting {
  return {
    classId: id,
    className: name,
    classSubjectId: id,
    day: TODAY,
    ends,
    endsAt: `${TODAY}T${ends}:00.000Z`,
    languages: [],
    note: null,
    plans: [{ id, itemId: id, picture: toPicture("paint-roller"), title }],
    roll: { slot: 1, taken },
    schoolId: toId(1),
    sessionSlot: 1,
    starts,
    startsAt: `${TODAY}T${starts}:00.000Z`,
    state: starts === "08:00" ? "taught" : "planned",
    subjectKey: "math",
    subjectName: {},
    topic: null,
  };
}

/** A teacher's morning: the class that's on, one button, and the one thing that waits. */
export function TeacherToday() {
  const t = useExtracted("schoolDemo");
  const { teacher } = useCast();
  const meetings = HOURS.map((hour) => toMeeting({ hour, title: t("Tables of equal ratios") }));
  const current = meetings.filter(({ classId }) => classId === CLASS_ID);
  const [meeting] = current;
  const at = { crestOf: nothing, dayAt: () => TODAY };

  const stops = useRoad({
    ...at,
    coming: [],
    day: { current },
    isKept: false,
    meetings,
    now: NOW,
    today: {
      classes: meetings.map(({ classId, className, schoolId }) => ({
        classId,
        className,
        next: null,
        schoolId,
        subjects: [],
      })),
    },
  });

  const things = useWaitingThings({
    ...at,
    lines: [],
    meetings: [],
    news: [],
    onFinish: nothing,
    owed: [],
    stuck: [],
    today: {
      fixedTests: [],
      newcomers: [],
      toCheck: [
        {
          assignmentId: null,
          classId: toId(7),
          className: "7B",
          count: TO_CHECK,
          subjects: [],
          work: null,
        },
      ],
    },
    unsaid: [],
  });

  return (
    <SchoolApp at="/today">
      <SchoolRoot hidesTitleOnPhone person={{ name: teacher }} title={t("Today")}>
        <div className="flex flex-col gap-6">
          <DayRoad stops={stops} />
          <CoverShelf>
            {meeting && (
              <ClassCover
                coming={null}
                hasLessons
                isKept={false}
                isOwed={false}
                isUnsent={false}
                meeting={meeting}
                nameClass={({ className }) => className}
                onAdding={nothing}
                onSaid={nothing}
                school={null}
                step="start"
                takesPhotos={false}
              />
            )}
            <WaitingCards moreHref="#" things={things} />
          </CoverShelf>
        </div>
      </SchoolRoot>
    </SchoolApp>
  );
}
