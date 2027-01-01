"use client";

import { CourseMenu } from "@/components/courses/course-menu";
import { DraftBar } from "@/components/courses/draft/draft-bar";
import { DraftBody } from "@/components/courses/draft/draft-body";
import { listToSettle } from "@/components/courses/draft/list-to-settle";
import { NewLessons } from "@/components/courses/need/new-lessons";
import { type SeenTraining } from "@/components/courses/seen-training";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { useExtracted } from "next-intl";
import { ADDRESS, TODAY, toId } from "./team-day";
import { TeamChildPage } from "./team-frame";
import { useBillCurrency } from "./team-local";
import { MAYA } from "./team-people";

export function CourseStart() {
  const t = useExtracted("teamDemo");
  const training = useDraft();
  const [edition] = training.editions;
  const currency = useBillCurrency();

  return (
    <TeamChildPage at="courses" back={t("Courses")} person={MAYA} title={training.title}>
      <NewLessons
        company={ADDRESS}
        cost={{ currency, kind: "company", lessonCents: TEAM_PRICES[currency].lesson }}
        fits={[]}
        training={{
          ...training,
          editions: edition
            ? [
                {
                  ...edition,
                  lessons: edition.lessons.map((lesson) => ({ ...lesson, writing: "notStarted" })),
                },
              ]
            : [],
          stage: "named",
        }}
      />
    </TeamChildPage>
  );
}

function useDraft(): SeenTraining {
  const t = useExtracted("teamDemo");
  const chapterId = toId(1);

  const lessons = [
    { minutes: 4, title: t("The day decides") },
    { minutes: 5, title: t("Damaged, changed their mind, or never came") },
    { minutes: 5, title: t("Say no and still help") },
    { minutes: 3, title: t("Write it on the order") },
  ];

  return {
    about: null,
    documents: [],
    editions: [
      {
        chapters: [{ id: chapterId, title: "" }],
        courseId: toId(1),
        id: toId(1),
        isBehind: false,
        isCatalog: false,
        isGoing: false,
        isReady: false,
        isWhole: true,
        language: "en",
        lessons: lessons.map((lesson, index) => ({
          ...lesson,
          chapterId,
          id: toId(index + 1),
          isRead: false,
          isUnsure: false,
          picture: null,
          writing: "written",
        })),
        naming: "done",
        toWrite: 0,
        untold: [],
        waiting: 0,
        waitingToWrite: 0,
      },
    ],
    id: toId(1),
    isOpen: false,
    isOwn: true,
    isRequired: false,
    keeper: null,
    law: null,
    lawGiving: null,
    left: {
      isEmpty: false,
      isLaw: false,
      isUnchecked: false,
      openPoints: 2,
      openQuestions: 1,
      unread: lessons.length,
      unwritten: 0,
    },
    notYet: "openPoints",
    official: null,
    picture: null,
    points: { all: 12, leftOut: 0 },
    policy: null,
    questions: [
      {
        answer: null,
        asked: null,
        choices: [t("We do"), t("The customer")],
        id: toId(1),
        question: t("Who pays to send it back?"),
      },
    ],
    said: [],
    situation: {
      id: toId(1),
      isRead: false,
      isTested: true,
      person: { age: 58, face: "sofa-arrived-torn", gender: "woman", name: "Diane" },
      picture: null,
      title: t("{name} wants her money back", { name: "Diane" }),
    },
    stage: "written",
    state: "draft",
    test: null,
    title: t("Refunds after 30 days"),
    today: new Date(TODAY),
    version: 1,
  };
}

export function CourseDraft() {
  const t = useExtracted("teamDemo");
  const training = useDraft();
  const currency = useBillCurrency();

  const cost = { currency, kind: "company" as const, lessonCents: TEAM_PRICES[currency].lesson };

  return (
    <TeamChildPage
      actions={<CourseMenu company={ADDRESS} training={training} />}
      at="courses"
      back={t("Courses")}
      bar={<DraftBar company={ADDRESS} cost={cost} isSettled={false} training={training} />}
      person={MAYA}
      title={training.title}
    >
      <DraftBody
        company={ADDRESS}
        cost={cost}
        items={listToSettle(training, { points: [] })}
        signable={[]}
        situations={{ ready: [], yours: [] }}
        toWrite={null}
        training={training}
      />
    </TeamChildPage>
  );
}
