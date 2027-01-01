"use client";

import { ItemView } from "@/components/library/item-view";
import { type LibraryPage } from "@zoonk/core/schools/library/get-library";
import { useExtracted } from "next-intl";
import { toPicture } from "./demo-plan-story";
import { SchoolApp } from "./school-app";
import { CLASS_ID, CLASS_NAME, toId, useSchoolPlace } from "./school-data";
import { useMixingClass } from "./school-mixing-class";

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
