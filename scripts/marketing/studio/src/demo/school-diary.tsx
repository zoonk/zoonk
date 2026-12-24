"use client";

import { DiaryPapers } from "@/components/diary/diary-papers";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { PrintArea } from "@zoonk/print/print-area";
import { useExtracted } from "next-intl";
import { SchoolApp } from "./school-app";
import { CLASS, CLASS_NAME, TEACHER, toId, useSchoolPlace } from "./school-data";
import { SCHOOLS } from "./school-frame";

const DAYS = [1, 2, 3, 4, 5, 8, 9, 10, 11, 12, 15, 16, 17, 18, 19];
/** Who was away, by their place in the class and the day's place in the month. */
const AWAY = new Set(["1:3", "1:4", "7:8", "11:1", "14:12", "17:6", "17:7", "20:10"]);

/** The class record a teacher hands in, filled in by the attendance they took. */
export function ClassRecord() {
  const t = useExtracted("schoolDemo");
  const { language, name, place, words } = useSchoolPlace();
  const math = place.subjects.find(({ key }) => key === "math");
  const { codes } = place.attendance;
  const [here = ""] = place.diary.here;
  const away = codes.find(({ meaning }) => meaning === "unexcused")?.short ?? "";
  const grade = place.stages.flatMap(({ grades }) => grades).find(({ key }) => key === "6");
  const [split] = place.terms;

  const termName = Object.fromEntries(
    Object.entries(split?.name ?? {}).map(([tag, text]) => [tag, text.replace("{n}", "1")]),
  );

  return (
    <SchoolApp at="/classes">
      <PlaceChildPage back={{ href: "#", label: CLASS_NAME }} title={words.diary}>
        <PrintArea onScreen="paper">
          <DiaryPapers
            facts={{
              asks: place.diary,
              className: CLASS_NAME,
              codes: codes.map(({ label, short }) => ({ label, short })),
              credits: [],
              crestUrl: null,
              documents: [
                {
                  classSubjectIds: [toId(1)],
                  id: "diary",
                  marks: [],
                  months: [
                    {
                      month: "2027-03",
                      rows: CLASS.map((student, row) => {
                        const cells = DAYS.map((_, column) =>
                          AWAY.has(`${row}:${column}`) ? away : here,
                        );

                        return {
                          cells,
                          enrollmentId: toId(row),
                          missed: cells.filter((cell) => cell === away).length,
                          name: student,
                          number: row + 1,
                        };
                      }),
                      times: DAYS.map((day) => ({
                        day: `2027-03-${String(day).padStart(2, "0")}`,
                        isTaken: true,
                        nth: null,
                      })),
                    },
                  ],
                  taught: [
                    t("Tables of equal ratios"),
                    t("Prices and speeds"),
                    t("Percent of a number"),
                  ].map((title, index) => ({
                    classSubjectId: toId(1),
                    day: `2027-03-0${index + 1}`,
                    isSkipped: false,
                    items: [{ code: null, id: toId(index), title }],
                    slot: 1,
                  })),
                  teachers: [TEACHER],
                  termKey: "1",
                },
              ],
              gradeNames: grade ? [grade.name] : [],
              language,
              languages: [language],
              place: place.code,
              schoolName: SCHOOLS.riverbend.name,
              subjects: math ? [{ id: toId(1), key: "math", name: math.name }] : [],
              terms: [{ key: "1", name: termName }],
              words,
              yearName: name({ en: "2027" }),
            }}
          />
        </PrintArea>
      </PlaceChildPage>
    </SchoolApp>
  );
}
