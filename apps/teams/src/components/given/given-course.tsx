import { getCompanyWordsPath, getNextPath, getPracticePath } from "@/lib/learn-paths";
import { getFinishPath } from "@/lib/required-paths";
import { PRACTICE_MINUTES } from "@zoonk/core/practice/practice-minutes";
import { type seeCourse } from "@zoonk/core/teams/lessons/see-course";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useFormatDuration } from "@zoonk/learn/_utils/time-format";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { ASKED, useAsked } from "./asked-words";
import { CountIt } from "./count-it";
import { ExcuseRow } from "./course-facts";
import { findNext, isBegun } from "./find-next";
import { LessonMark, LessonRow, LessonsByChapter } from "./given-lessons";

type SeenCourse = z.output<typeof seeCourse.output>;
type InCompany = { company: string };

function AskedRows({
  company,
  givenId,
  waitsFor,
}: InCompany & Pick<SeenCourse, "givenId" | "waitsFor">) {
  const asked = useAsked();

  // What the company wrote has a row of its own, which stays once it's read.
  const needs = ASKED.filter((need) => need !== "companyWords" && waitsFor.includes(need));

  return needs.map((need) => {
    const { icon: Icon, title } = asked[need];

    return (
      <ListRowLink href={getFinishPath(company, givenId)} key={need}>
        <ListRowIcon>
          <Icon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{title}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    );
  });
}

function CompanyWordsRow({
  company,
  givenId,
  isNext,
  isRead,
}: InCompany & Pick<SeenCourse, "givenId"> & { isNext: boolean; isRead: boolean }) {
  const { companyWords } = useAsked();

  return (
    <ListRowLink href={getCompanyWordsPath(company, givenId)}>
      <ListRowLeading>
        <LessonMark isDone={isRead} isNext={isNext} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{companyWords.title}</ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}

function PracticeRow({
  company,
  isNext,
  practice: { isDone, situationId, title, workId },
}: InCompany & { isNext: boolean; practice: NonNullable<SeenCourse["practice"]> }) {
  const toLength = useFormatDuration();

  return (
    <ListRowLink href={getPracticePath({ company, situationId, workId: workId ?? undefined })}>
      <ListRowLeading>
        <LessonMark isDone={isDone} isNext={isNext} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>{toLength(PRACTICE_MINUTES)}</ListRowTrailing>
    </ListRowLink>
  );
}

export function GivenCourse({ company, ...course }: InCompany & SeenCourse) {
  const { canCountAlone, chapters, companyWords, excuse, givenId, lessons, title } = course;
  const { practice, waitsFor } = course;
  const next = findNext(lessons);
  // It opens the course, until somebody goes on with the lessons first.
  const isPracticeNext = practice !== null && !practice.isDone && (!next || !isBegun(lessons));
  const isWordsNext = waitsFor[0] === "companyWords";
  const nextId = isPracticeNext || isWordsNext ? undefined : next?.id;
  const isLong = chapters.length > 1;
  // One that left the course since is still theirs to finish.
  const listed = isLong ? lessons.filter(({ chapterId }) => chapterId === null) : lessons;

  const [check, taught] = [
    listed.filter((one) => one.isCheck),
    listed.filter((one) => !one.isCheck),
  ];

  const toRow = (lesson: SeenCourse["lessons"][number]) => (
    <LessonRow
      company={company}
      givenId={givenId}
      isNext={lesson.id === nextId}
      key={lesson.id}
      lesson={lesson}
    />
  );

  const words = companyWords && (
    <CompanyWordsRow
      company={company}
      givenId={givenId}
      isNext={isWordsNext}
      isRead={companyWords.isRead}
    />
  );

  const asked = <AskedRows company={company} givenId={givenId} waitsFor={waitsFor} />;

  return (
    <>
      {excuse && <ExcuseRow excuse={excuse} />}
      {canCountAlone && <CountIt company={company} givenId={givenId} title={title} />}
      <ListGroup className="empty:hidden">
        {practice && <PracticeRow company={company} isNext={isPracticeNext} practice={practice} />}
        {taught.map((lesson) => toRow(lesson))}
        {!isLong && words}
        {!isLong && check.map((lesson) => toRow(lesson))}
        {!isLong && asked}
      </ListGroup>
      {isLong && (
        <>
          <LessonsByChapter
            chapters={chapters}
            company={company}
            givenId={givenId}
            lessons={lessons}
            nextId={nextId}
          />
          <ListGroup className="empty:hidden">
            {words}
            {check.map((lesson) => toRow(lesson))}
            {asked}
          </ListGroup>
        </>
      )}
    </>
  );
}

export function CourseBar({
  company,
  givenId,
  lessons,
  practice,
  waitsFor,
}: InCompany & Pick<SeenCourse, "givenId" | "lessons" | "practice" | "waitsFor">) {
  const t = useExtracted();
  const next = findNext(lessons);
  const isStarted = isBegun(lessons);

  const href = getNextPath({
    company,
    givenId,
    isStarted,
    isWordsNext: waitsFor[0] === "companyWords",
    lessonId: next?.id ?? null,
    practice: waitsFor.includes("practice") ? (practice?.situationId ?? null) : null,
  });

  return (
    href && (
      <BottomBar>
        <BottomBarActions>
          <EnterLink href={href}>
            {isStarted
              ? t("Continue")
              : t({
                  description:
                    "[start-button] Begins an activity, lesson, goal, or other learning flow.",
                  message: "Start",
                })}
          </EnterLink>
        </BottomBarActions>
      </BottomBar>
    )
  );
}
