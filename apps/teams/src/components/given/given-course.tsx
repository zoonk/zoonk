import { ByDay, useDayWords } from "@/components/given/day";
import { getNextPath, getPracticePath } from "@/lib/learn-paths";
import { getFinishPath } from "@/lib/required-paths";
import { type seeCourse } from "@zoonk/core/teams/lessons/see-course";
import { type WorkNeed } from "@zoonk/core/teams/work/work-facts";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useFormatDuration } from "@zoonk/learn/_utils/time-format";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { ClockIcon, FileSignatureIcon, type LucideIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { CountIt } from "./count-it";
import { findNext, isBegun } from "./find-next";
import { LessonMark, LessonRow, LessonsByChapter } from "./given-lessons";

type SeenCourse = z.output<typeof seeCourse.output>;
type InCompany = { company: string };

export function CourseFacts({
  doneOn,
  dueOn,
  givenBy,
  lessons,
  today,
}: Pick<SeenCourse, "doneOn" | "dueOn" | "givenBy" | "lessons" | "today">) {
  const t = useExtracted();
  const words = useDayWords(today);
  const toLength = useFormatDuration();
  const minutes = lessons.reduce((sum, lesson) => sum + lesson.minutes, 0);

  return (
    <>
      {givenBy && (
        <span className="flex items-center gap-2">
          <PersonAvatar person={{ name: givenBy }} />
          {givenBy}
        </span>
      )}
      {doneOn ? (
        <span>
          {t({
            description:
              "Under a course's title. {day} is when somebody finished it, such as Jan 5.",
            message: "Finished {day}",
            values: { day: words(doneOn) },
          })}
        </span>
      ) : (
        <ByDay day={dueOn} today={today} />
      )}
      {lessons.length > 0 && <span>{toLength(minutes)}</span>}
    </>
  );
}

const ASKED = [
  "time",
  "signature",
  "inPerson",
  "signedSheet",
] as const satisfies readonly WorkNeed[];

function useAsked(): Record<(typeof ASKED)[number], { icon: LucideIcon; title: string }> {
  const t = useExtracted();

  return {
    inPerson: {
      icon: UsersIcon,
      title: t({
        description: "Part of a course at work: somebody has to teach it in person.",
        message: "A part taught in person",
      }),
    },
    signature: {
      icon: FileSignatureIcon,
      title: t({
        description: "Part of a course at work: reading a policy and signing it.",
        message: "Read and sign the policy",
      }),
    },
    signedSheet: {
      icon: FileSignatureIcon,
      title: t({
        description: "Part of a course at work: a paper signed by hand.",
        message: "Sign the sheet on paper",
      }),
    },
    time: {
      icon: ClockIcon,
      title: t({
        description:
          "Part of a course at work: the law asks for more minutes than somebody spent in its lessons.",
        message: "A few more minutes in the lessons",
      }),
    },
  };
}

function AskedRows({
  company,
  givenId,
  waitsFor,
}: InCompany & Pick<SeenCourse, "givenId" | "waitsFor">) {
  const asked = useAsked();

  return ASKED.filter((need) => waitsFor.includes(need)).map((need) => {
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

function PracticeRow({
  company,
  isNext,
  practice: { isDone, situationId, title, workId },
}: InCompany & { isNext: boolean; practice: NonNullable<SeenCourse["practice"]> }) {
  return (
    <ListRowLink href={getPracticePath({ company, situationId, workId: workId ?? undefined })}>
      <ListRowLeading>
        <LessonMark isDone={isDone} isNext={isNext} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}

export function GivenCourse({ company, ...course }: InCompany & SeenCourse) {
  const { canCountAlone, chapters, givenId, lessons, practice, title, waitsFor } = course;
  const next = findNext(lessons);
  // It opens the course, until somebody goes on with the lessons first.
  const isPracticeNext = practice !== null && !practice.isDone && (!next || !isBegun(lessons));
  const nextId = isPracticeNext ? undefined : next?.id;
  const isLong = chapters.length > 1;
  // One that left the course since is still theirs to finish.
  const listed = isLong ? lessons.filter(({ chapterId }) => chapterId === null) : lessons;

  const asked = <AskedRows company={company} givenId={givenId} waitsFor={waitsFor} />;

  return (
    <>
      {canCountAlone && <CountIt company={company} givenId={givenId} title={title} />}
      <ListGroup className="empty:hidden">
        {practice && <PracticeRow company={company} isNext={isPracticeNext} practice={practice} />}
        {listed.map((lesson) => (
          <LessonRow
            company={company}
            givenId={givenId}
            isNext={lesson.id === nextId}
            key={lesson.id}
            lesson={lesson}
          />
        ))}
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
          <ListGroup className="empty:hidden">{asked}</ListGroup>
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
