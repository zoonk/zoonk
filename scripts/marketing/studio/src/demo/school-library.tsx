"use client";

import { FoundItems } from "@/components/library/found-items";
import { ItemView } from "@/components/library/item-view";
import { LibraryField } from "@/components/library/library-field";
import { PlanScreen } from "@/components/plan/plan-screen";
import { type FoundItem } from "@zoonk/core/schools/library/find-in-library";
import { type LibraryPage } from "@zoonk/core/schools/library/get-library";
import { useExtracted } from "next-intl";
import { toPicture } from "./demo-plan-story";
import { SchoolApp, SchoolRoot } from "./school-app";
import { CLASS_ID, CLASS_NAME, TODAY, toId, useCast, useSchoolPlace } from "./school-data";
import { useMixingClass } from "./school-mixing-class";

const CLASS_DAY = "2027-03-18";
const noop = () => null;

/** A few codes of the reader's own curriculum, each under a title of ours. */
function useCodes(): { found: { code: string; picture: string; title: string }[]; typed: string } {
  const t = useExtracted("schoolDemo");
  const { place } = useSchoolPlace();

  return place.code === "BR"
    ? {
        found: [
          { code: "EF06MA07", picture: "pizza", title: t("Fractions of the same size") },
          {
            code: "EF06MA08",
            picture: "stock-chart",
            title: t("Fractions and decimals on a line"),
          },
          { code: "EF06MA09", picture: "layered-cake", title: t("A fraction of an amount") },
          { code: "EF06MA10", picture: "square-tile", title: t("Add and subtract fractions") },
        ],
        typed: "EF06MA",
      }
    : {
        found: [
          { code: "6.RP.A.3a", picture: "paint-roller", title: t("Tables of equal ratios") },
          { code: "6.RP.A.3b", picture: "price-tag", title: t("Prices and speeds") },
          { code: "6.RP.A.3c", picture: "banknote", title: t("Percent of a number") },
          { code: "6.RP.A.3d", picture: "balance-scale", title: t("Change one unit into another") },
        ],
        typed: "6.RP.A.3",
      };
}

/** A code typed in the library, and what it finds. */
export function LibraryTyped() {
  const t = useExtracted("schoolDemo");
  const { found, typed } = useCodes();
  const { teacher } = useCast();

  const items = found.map(({ code, picture, title }, index): FoundItem => ({
    classes: [],
    code,
    credit: null,
    gradeKey: null,
    id: toId(index),
    isWritten: true,
    picture: toPicture(picture),
    title,
  }));

  return (
    <SchoolApp at="/library">
      <SchoolRoot person={{ name: teacher }} title={t("Library")}>
        <div className="flex flex-col gap-6">
          <LibraryField isPending={false} label={t("Library")} onType={noop} typed={typed} />
          <FoundItems gradeNames={{}} items={items} />
        </div>
      </SchoolRoot>
    </SchoolApp>
  );
}

function useTrack(className: string): NonNullable<LibraryPage["track"]> {
  return {
    age: 11,
    classId: CLASS_ID,
    className,
    classSubjectId: toId(1),
    curriculum: null,
    gradeKey: "6",
    gradeName: {},
    isOneOfSeveral: false,
    isOver: false,
    isTimed: true,
    planned: [],
    room: [],
    schoolId: toId(1),
    subjectKey: "math",
    subjectName: {},
    taughtItemIds: [],
    times: [],
  };
}

const LESSON_MINUTES = 12;

function CodeScreen({
  className,
  item,
  lesson,
  picture,
}: {
  className: string;
  item: Pick<LibraryPage["item"], "code" | "language" | "text" | "title">;
  lesson: string;
  /** Of the topic, which its lesson goes by too. */
  picture: string;
}) {
  const t = useExtracted("schoolDemo");
  const { language } = item;
  const content = useMixingClass();
  const track = useTrack(className);

  return (
    <SchoolApp at="/library">
      <ItemView
        asked={{}}
        back={{ href: "#", label: t("Library") }}
        classes={[
          {
            className,
            classSubjectId: toId(1),
            gradeKey: null,
            plannedDay: null,
            plannedId: null,
            time: null,
          },
        ]}
        gradeNames={{}}
        languages={[language]}
        page={{
          asksAbout: [],
          board: track,
          item: {
            credit: null,
            curriculum: "",
            framework: "",
            gradeKeys: ["6"],
            heading: null,
            id: toId(1),
            isExam: false,
            isOffered: true,
            isShared: false,
            isWriting: false,
            link: null,
            picture: toPicture(picture),
            subjectKeys: ["math"],
            ...item,
          },
          lessons: [
            {
              id: toId(1),
              minutes: LESSON_MINUTES,
              picture: toPicture(picture),
              stage: null,
              title: lesson,
            },
          ],
          moreLessons: false,
          moreWriting: false,
          others: [],
          plan: {
            content,
            corrects: [],
            id: toId(1),
            itemIds: [],
            language,
            stage: null,
            version: 1,
          },
          planned: null,
          questions: 0,
          task: null,
          time: null,
          track,
          wait: null,
        }}
        timeZone="America/Chicago"
      />
    </SchoolApp>
  );
}

/** Everything ready for one code, under our own title: that curriculum's license keeps its words. */
export function CodeUs() {
  const t = useExtracted("schoolDemo");
  const { language } = useSchoolPlace();

  return (
    <CodeScreen
      className={CLASS_NAME}
      item={{ code: "6.RP.A.3a", language, text: null, title: t("Tables of equal ratios") }}
      lesson={t("Paint that matches")}
      picture="paint-roller"
    />
  );
}

/** The same in Brazil, whose curriculum's words anyone may show. */
export function CodeBrazil() {
  const t = useExtracted("schoolDemo");

  return (
    <CodeScreen
      className="6º A"
      item={{
        code: "EF06MA07",
        language: "pt",
        text: "Compreender, comparar e ordenar frações associadas às ideias de partes de inteiros e resultado de divisão, identificando frações equivalentes.",
        title: t("Fractions of the same size"),
      }}
      lesson={t("Same slice, another name")}
      picture="pizza"
    />
  );
}

/** One class, step by step, ready to print. */
export function ClassPlan() {
  const t = useExtracted("schoolDemo");
  const { language } = useSchoolPlace();
  const { schoolName, students } = useCast();
  const content = useMixingClass();

  const time = {
    day: CLASS_DAY,
    ends: "09:50",
    isOver: false,
    itemId: null,
    slot: 1,
    starts: "09:00",
  };

  return (
    <SchoolApp at="/library">
      <PlanScreen
        back={{ href: "#", label: t("Tables of equal ratios") }}
        fit={null}
        next={null}
        page={{
          changes: null,
          content: { ...content, hasCheck: true, hasWorksheet: true, links: [] },
          item: {
            code: "6.RP.A.3a",
            credit: null,
            curriculum: "",
            framework: "",
            gradeKeys: ["6"],
            heading: null,
            id: toId(1),
            isExam: false,
            isOffered: true,
            isShared: false,
            isWriting: false,
            language,
            link: null,
            picture: toPicture("paint-roller"),
            subjectKeys: ["math"],
            text: null,
            title: t("Tables of equal ratios"),
          },
          lessons: [],
          names: {},
          newer: null,
          otherLanguages: [],
          own: null,
          shared: null,
          wait: null,
        }}
        ready={null}
        seen={{
          class: {
            age: 11,
            asksAi: false,
            classId: CLASS_ID,
            className: CLASS_NAME,
            classSubjectId: toId(1),
            gradeKey: "6",
            gradeName: {},
            hasLessons: true,
            languages: [language],
            letsStudentsIn: true,
            place: "US",
            readsPlans: false,
            room: [],
            school: { crestUrl: null, id: toId(1), name: schoolName },
            students: students.length,
            subjectKey: "math",
            subjectName: {},
            taughtItemIds: [],
            times: [time],
            today: TODAY,
            writesFromFiles: false,
          },
          day: CLASS_DAY,
          ends: time.ends,
          gradeKey: null,
          id: toId(1),
          isMine: true,
          itemIds: [toId(1)],
          may: { askAi: toId(1), change: true, read: false },
          note: null,
          own: null,
          planId: toId(1),
          planner: null,
          previous: null,
          previousPlanId: null,
          review: null,
          revision: 0,
          said: null,
          seenPlanId: null,
          slot: 1,
          starts: time.starts,
          state: "planned",
          undoes: false,
          words: "",
        }}
      />
    </SchoolApp>
  );
}
