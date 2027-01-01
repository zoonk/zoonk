"use client";

import { SchoolProviders } from "@/components/app/school-providers";
import { CheckLanguages } from "@/components/language/check-languages";
import { type LanguageOptions } from "@/components/language/language-options";
import { Roster } from "@/components/language/roster";
import { StudentLesson } from "@/components/language/student-lesson";
import { type Week } from "@/components/language/week";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { getLanguageName } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";
import { toPicture } from "./lesson-picture";
import { SchoolApp } from "./school-app";
import { CLASS_ID, toId, toShownName, useCast, useSchoolPlace } from "./school-data";
import { StudentScreen } from "./school-student";

const MONDAY = "2027-03-08";
const WEEKS = 6;
const TARGET = 20;

/** Each student's minutes this week, in the class's order. */
const MINUTES = [
  21, 8, 24, 20, 27, 14, 22, 20, 25, 31, 20, 23, 16, 22, 20, 28, 21, 4, 24, 20, 26, 22, 20, 23,
];

const SO_FAR = 12;
/** What every one of the classes from Duolingo is. */
const GRADE = "7";

const FROM_ENGLISH = ["es", "fr", "de"] as const;
const FROM_ELSEWHERE = ["en", "es", "fr", "de"] as const;

/** What the classes learn, the one with two of them first: Spanish, or English wherever it isn't the school's own. */
function useTaught(): LanguageOptions {
  const userLanguage = useAppLocale();
  const codes = userLanguage === "en" ? FROM_ENGLISH : FROM_ELSEWHERE;

  return codes
    .filter((code) => code !== userLanguage)
    .map((code) => ({ code, name: getLanguageName({ targetLanguage: code, userLanguage }) }));
}

function useMainLanguage() {
  const [main] = useTaught();
  return { code: main?.code ?? "es", name: main?.name ?? "" };
}

/** What came back from Duolingo's reports: each class with its students and its language. */
export function DuolingoClasses() {
  const { look } = useCast();
  const { place } = useSchoolPlace();
  const userLanguage = useAppLocale();
  const languages = useTaught();
  const grades = place.stages.flatMap((stage) => stage.grades);
  const [first, second, third] = languages;

  const classes = [
    { language: first, students: 26, year: 1 },
    { language: first, students: 24, year: 2 },
    { language: second, students: 22, year: 1 },
    { language: third, students: 19, year: 1 },
  ].map(({ language, students, year }) => ({
    code: language?.code ?? "es",
    name: `${language?.name} ${year}`,
    students,
  }));

  return (
    <SchoolProviders>
      <CheckLanguages
        asksLogins={false}
        duolingo={{
          classes: classes.map(({ code, name, students }) => ({
            gradeKeys: [GRADE],
            isHere: false,
            isLearning: false,
            key: name,
            language: code,
            mayLearn: true,
            name,
            newStudents: students,
            students,
          })),
          hasLanguages: true,
          readers: [],
          teaches: userLanguage,
        }}
        importId={toId(1)}
        languages={languages}
        school={{ ...look, id: toId(1) }}
        seen={{
          classes: classes.map(({ name, students }) => ({ key: name, name, names: [], students })),
          counts: { classes: classes.length, families: 0, known: 0, staff: 0, students: 91 },
          doubts: {
            classes: [],
            emails: null,
            grades: [],
            language: false,
            noClass: 0,
            pair: null,
            rows: [],
            samePerson: [],
            sharedName: null,
            teaches: [],
          },
          duolingo: null,
          grades: grades.map(({ key, name, short }) => ({ key, mayLearn: true, name, short })),
          keepsRecords: true,
          left: 0,
          leftOut: [],
          state: "asking",
          undoUntil: null,
          unreadPhones: [],
        }}
      />
    </SchoolProviders>
  );
}

/** A class's week in a language: who did their minutes, and how far everybody else is. */
export function LanguageWeek() {
  const { students } = useCast();
  const { code, name } = useMainLanguage();

  const weeks = Array.from({ length: WEEKS }, (_, back): Week => ({
    from: addIsoDays({ day: MONDAY, days: -back * DAYS_PER_WEEK }),
    minutes: TARGET,
    students: students.map((full, index) => ({
      days: [],
      enrollmentId: toId(index + 100),
      minutes: MINUTES[index] ?? TARGET,
      name: toShownName(full),
      personId: toId(index + 200),
      target: TARGET,
    })),
  }));

  return (
    <SchoolApp at="/classes">
      <Roster
        className={name}
        classSubjectId={toId(1)}
        index={0}
        report={{
          canExport: true,
          canTeach: true,
          classId: CLASS_ID,
          courseId: toId(2),
          language: code,
          own: [],
          rule: { enrollmentIds: [], from: MONDAY, minutes: TARGET },
          starts: MONDAY,
          weeks,
        }}
      />
    </SchoolApp>
  );
}

/** A student's day when what's next is their own next lesson in a language. */
export function LanguageDay() {
  const t = useExtracted("schoolDemo");
  const { code, name } = useMainLanguage();

  return (
    <StudentScreen
      day={{
        catchUp: null,
        due: [],
        isInClass: false,
        next: [],
        replies: [],
        speaking: [
          {
            courseId: toId(2),
            subject: { id: toId(1), key: "", language: code, name: { en: name } },
          },
        ],
        tests: [],
        top: null,
      }}
      goal={{ share: 0.6 }}
      language={
        <StudentLesson
          classSubjectId={toId(1)}
          courseId={toId(2)}
          language={name}
          seen={{
            check: "none",
            due: 0,
            lesson: {
              id: toId(3),
              picture: toPicture("bread-loaf"),
              review: false,
              title: t({
                description:
                  "The title of a lesson in a language: what you say while you have lunch.",
                message: "At lunch",
              }),
            },
            lessonOn: toId(3),
            targetLanguage: code,
            week: { minutes: SO_FAR, target: TARGET },
          }}
        />
      }
    />
  );
}
