"use client";

import { AttendanceScreen } from "@/components/attendance/attendance-screen";
import { useExtracted } from "next-intl";
import { SchoolApp } from "./school-app";
import {
  CLASS,
  CLASS_ID,
  CLASS_NAME,
  TODAY,
  toId,
  toShownName,
  useSchoolPlace,
} from "./school-data";

const AWAY = new Set(["Ben Carter", "Rosa Duarte"]);
const LATE = "Omar Khan";
const TOLD = "Rosa Duarte";

/** Everyone starts as here; a tap marks who isn't. */
export function Attendance() {
  const t = useExtracted("schoolDemo");
  const { language, place } = useSchoolPlace();
  const { codes } = place.attendance;
  const keyOf = (meaning: string) => codes.find((code) => code.meaning === meaning)?.key ?? null;

  const slot = { classSubjectId: null, isTaken: false, slot: 1, starts: null, subjectName: null };

  return (
    <SchoolApp at="/today">
      <AttendanceScreen
        back={{ href: "#", label: t("Today") }}
        onDone={() => null}
        roll={{
          canChange: true,
          classId: CLASS_ID,
          className: CLASS_NAME,
          codes: codes.flatMap(({ meaning, ...code }) =>
            meaning === "not-expected" ? [] : [{ ...code, meaning }],
          ),
          day: TODAY,
          every: "day",
          hasCards: language !== "en",
          isOpen: true,
          languages: [language],
          revision: 0,
          schoolId: toId(1),
          seenBy: toId(2),
          slot,
          slots: [slot],
          students: CLASS.map((full, index) => ({
            alerts: [],
            code:
              (AWAY.has(full) && keyOf("unexcused")) || (full === LATE && keyOf("late")) || null,
            enrollmentId: toId(index + 100),
            found: null,
            name: toShownName(full),
            number: index + 1,
            personId: toId(index + 200),
            told: full === TOLD ? { words: null } : null,
          })),
          takenBy: null,
          today: TODAY,
          yearStarts: TODAY,
        }}
      />
    </SchoolApp>
  );
}
