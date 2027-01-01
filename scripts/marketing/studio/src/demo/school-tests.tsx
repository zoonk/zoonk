"use client";

import { GiveTest } from "@/components/tests/give-test";
import { TestResults as SchoolTestResults } from "@/components/tests/test-results";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useExtracted, useFormatter } from "next-intl";
import { SchoolApp } from "./school-app";
import {
  CLASS_ID,
  CLASS_NAME,
  TODAY,
  toId,
  toShownName,
  useCast,
  useSchoolPlace,
} from "./school-data";

/** How many answered each choice of the question the class missed most. */
const TALLY = [
  { count: 11, isRight: false, share: 0.18 },
  { count: 9, isRight: true, share: 0.75 },
  { count: 3, isRight: false, share: 0.42 },
  { count: 1, isRight: false, share: 0.24 },
];

const POINTS = 10;
const SCORES = [8, 9, 6, 8, 7, 9, 5, 8, 10, 7, 8, 6];

/** What the class missed first, then every skill. */
export function TestResults() {
  const t = useExtracted("schoolDemo");
  const format = useFormatter();
  const { language } = useSchoolPlace();
  const { students } = useCast();
  const text = t("18 of 24 students walk to school. What percent is that?");

  const skills = [
    { name: t("Percent of a number"), right: 33 },
    { name: t("Prices and speeds"), right: 53 },
    { name: t("Tables of equal ratios"), right: 63 },
  ];

  return (
    <SchoolApp at="/classes">
      <SchoolTestResults
        assignmentId={toId(1)}
        classes={[]}
        isPrinting={false}
        onPrint={() => null}
        test={{
          askedItemIds: [],
          classId: CLASS_ID,
          className: CLASS_NAME,
          classSubjectId: toId(1),
          day: "2027-03-10",
          exam: null,
          firstDay: TODAY,
          hasLessons: true,
          isFirst: false,
          isForAll: true,
          isGiven: true,
          isMine: true,
          isOpen: false,
          keepsResults: false,
          languages: [language],
          lastDay: null,
          lists: [],
          mayChange: true,
          mayCountLate: false,
          mayGiveTime: false,
          mayKeepOpen: false,
          mayShare: true,
          minutes: null,
          missedId: "missed",
          nextDay: null,
          offersCards: false,
          questions: [
            {
              blanks: 0,
              choices: TALLY.map(({ share, ...choice }) => ({
                ...choice,
                text: format.number(share, { style: "percent" }),
              })),
              fitsCard: true,
              fixedAt: null,
              found: null,
              id: "missed",
              itemId: null,
              language,
              of: students.length,
              right: 9,
              skillId: null,
              support: { context: null, image: null, visual: null },
              text,
            },
          ],
          round: null,
          schoolId: toId(1),
          shown: null,
          skillNames: {},
          skills: skills.map((skill, index) => ({
            ...skill,
            of: students.length * 3,
            skillId: toId(index),
            students: [],
          })),
          students: students.map((full, index) => ({
            cameAfter: false,
            enrollmentId: toId(index + 100),
            fit: null,
            name: toShownName(full),
            personId: toId(index + 200),
            score: { got: SCORES[index % SCORES.length] ?? 0, of: POINTS, waiting: 0 },
            state: "done",
            variant: null,
            wasAway: false,
            workId: toId(index + 300),
          })),
          timeZone: "UTC",
          title: t("Ratios test"),
          today: TODAY,
          tries: 1,
          versions: 1,
          way: "paper",
          youngest: null,
        }}
      />
    </SchoolApp>
  );
}

/** The real one's size and pace, as each exam's own notice gives them. */
const OFFICIAL = {
  BR: [
    {
      key: "enem",
      minutes: 150,
      name: "ENEM",
      part: "Matemática e suas Tecnologias",
      questions: 45,
    },
    { key: "saeb", minutes: 50, name: "Saeb", part: null, questions: 26 },
  ],
  US: [{ key: "sat", minutes: 70, name: "SAT", part: "Math", questions: 44 }],
};

/** A test shaped like the one the class will sit, one tap away. */
export function OfficialExams() {
  const t = useExtracted("schoolDemo");
  const { language, place } = useSchoolPlace();
  const math = place.subjects.find(({ key }) => key === "math");
  const exams = place.code === "BR" ? OFFICIAL.BR : OFFICIAL.US;
  const className = place.code === "BR" ? "3ª série A" : "11B";

  return (
    <SchoolApp at="/classes">
      <PlaceChildPage
        back={{ href: "#", label: className }}
        measure="column"
        title={t("Give work")}
      >
        <GiveTest
          classSubjectId={toId(1)}
          menu={{
            canListen: false,
            className,
            dueDays: [],
            exams: exams.map((exam) => ({ ...exam, realQuestions: exam.questions })),
            goAhead: null,
            hadFirstTest: true,
            hasCourse: true,
            hasTaught: true,
            hasLessons: true,
            languages: [language],
            lastDay: TODAY,
            lessons: [],
            ownTests: [],
            schoolId: toId(1),
            skills: [],
            students: [],
            subjectKey: "math",
            subjectName: math?.name ?? {},
            testDrafts: [],
            today: TODAY,
            topics: [],
          }}
        />
      </PlaceChildPage>
    </SchoolApp>
  );
}
