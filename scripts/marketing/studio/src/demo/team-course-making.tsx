"use client";

import { BOX_CLASSES } from "@/components/app/box-link";
import { CourseDraft as Draft, type SeenTraining } from "@/components/courses/course-draft";
import { CourseMenu } from "@/components/courses/course-menu";
import { DraftBar } from "@/components/courses/draft-bar";
import { useNeedWords } from "@/components/courses/need-words";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { CompanyBoxButton } from "@zoonk/learn/company/problem-box";
import { AttachedChips } from "@zoonk/learn/onboarding/entry/attached-chips";
import { ComposerBox } from "@zoonk/learn/onboarding/entry/goal-box";
import { useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { Paperclip } from "@zoonk/learn/onboarding/entry/paperclip";
import { FolderIcon, PlusIcon, SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ADDRESS, TODAY, toId } from "./team-day";
import { Row, TeamChildPage } from "./team-frame";
import { useBillCurrency } from "./team-local";
import { MAYA } from "./team-people";

const ignore = () => null;

export function CourseStart() {
  const t = useExtracted("teamDemo");
  const { example, label } = useNeedWords();
  const goal = useGoalFieldAction({ onSend: ignore });

  return (
    <TeamChildPage at="courses" back={t("Courses")} person={MAYA} title={t("New course")}>
      <ComposerBox
        classNames={BOX_CLASSES}
        defaultValue={example.replace(/…$/u, "")}
        example=""
        goal={goal}
        label={label}
        material={
          <AttachedChips
            items={[
              {
                id: toId(1),
                kind: "file",
                readStatus: "readable",
                title: t({ description: "A file's name.", message: "Refund policy 2027.pdf" }),
              },
            ]}
            onRemove={ignore}
          />
        }
      >
        <Paperclip canAttach full={false} onAsk={ignore} onFiles={ignore} />
        <CompanyBoxButton busy={false}>{t("Continue")}</CompanyBoxButton>
      </ComposerBox>
      <PageSection>
        <PageSectionTitle>{t("Or start from")}</PageSectionTitle>
        <ListGroup>
          <Row icon={FolderIcon} opens>
            {t("Your documents")}
          </Row>
          <Row icon={SparklesIcon} opens>
            {t("Your own AI")}
          </Row>
          <Row icon={PlusIcon} opens>
            {t("A blank one")}
          </Row>
        </ListGroup>
      </PageSection>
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
      person: { age: 58, gender: "woman", name: "Diane" },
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
      bar={<DraftBar company={ADDRESS} cost={cost} openPointIds={[]} training={training} />}
      person={MAYA}
      title={training.title}
    >
      <Draft
        company={ADDRESS}
        cost={cost}
        signable={[]}
        situations={{ ready: [], yours: [] }}
        training={training}
      />
    </TeamChildPage>
  );
}
