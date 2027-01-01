"use client";

import { GiveCover } from "@/components/work/give-cover";
import { GiveKinds } from "@/components/work/give-kinds";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useExtracted } from "next-intl";
import { toPicture } from "./lesson-picture";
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

const TOMORROW = "2027-03-12";
const LESSON_MINUTES = 12;

/** What a class can be given, with nothing of its own yet. */
export function useGiveMenu() {
  const { language, place } = useSchoolPlace();
  const math = place.subjects.find(({ key }) => key === "math");

  return {
    canListen: false,
    className: CLASS_NAME,
    dueDays: [TOMORROW],
    exams: [],
    goAhead: null,
    hadFirstTest: true,
    hasCourse: true,
    hasLessons: true,
    hasTaught: true,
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
  };
}

/** The next thing for a class, already filled in, and the other kinds of work under it. */
export function GiveWork() {
  const t = useExtracted("schoolDemo");
  const menu = useGiveMenu();
  const { students } = useCast();

  const lesson = {
    minutes: LESSON_MINUTES,
    picture: toPicture("paint-roller"),
    title: t("Paint that matches"),
  };

  return (
    <SchoolApp at="/classes">
      <PlaceChildPage
        back={{ href: "#", label: CLASS_NAME }}
        title={t({
          description: "Over what a teacher may give a class. {name} is the class, such as 6A.",
          message: "What should {name} do?",
          values: { name: CLASS_NAME },
        })}
      >
        <GiveCover
          classId={CLASS_ID}
          classSubjectId={toId(1)}
          forIds={[]}
          given={{
            ...menu,
            isForAll: true,
            making: null,
            students: students.map((full, index) => ({
              age: 11,
              enrollmentId: toId(index + 100),
              name: toShownName(full),
              personId: toId(index + 200),
            })),
            what: null,
          }}
          what={{ ...lesson, kind: "lesson", lessonId: toId(1) }}
        />
        <PageSection>
          <PageSectionTitle>{t("Something else")}</PageSectionTitle>
          <GiveKinds
            classId={CLASS_ID}
            classSubjectId={toId(1)}
            menu={{ ...menu, lessons: [{ ...lesson, id: toId(1) }] }}
            personIds={[]}
          />
        </PageSection>
      </PlaceChildPage>
    </SchoolApp>
  );
}
