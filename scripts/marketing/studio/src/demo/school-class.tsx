"use client";

import { AttendanceScreen } from "@/components/attendance/attendance-screen";
import { useExtracted } from "next-intl";
import { SchoolApp } from "./school-app";
import {
  AWAY,
  CLASS_ID,
  CLASS_NAME,
  LATE,
  TODAY,
  TOLD_AWAY,
  toId,
  toShownName,
  useCast,
  useSchoolPlace,
} from "./school-data";

/** Everyone starts as here; a tap marks who isn't. */
export function Attendance() {
  const t = useExtracted("schoolDemo");
  const { language, place } = useSchoolPlace();
  const { students } = useCast();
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
          students: students.map((full, index) => ({
            alerts: [],
            code:
              ((index === AWAY || index === TOLD_AWAY) && keyOf("unexcused")) ||
              (index === LATE && keyOf("late")) ||
              null,
            enrollmentId: toId(index + 100),
            found: null,
            name: toShownName(full),
            number: index + 1,
            personId: toId(index + 200),
            told: index === TOLD_AWAY ? { comesLater: false, words: null } : null,
          })),
          takenBy: null,
          today: TODAY,
          yearStarts: TODAY,
        }}
      />
    </SchoolApp>
  );
}
