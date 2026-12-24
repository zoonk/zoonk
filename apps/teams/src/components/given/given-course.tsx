import { ByDay, useDayWords } from "@/components/given/day";
import { getLessonPath, getNextPath, getPracticePath } from "@/lib/learn-paths";
import { getFinishPath } from "@/lib/required-paths";
import { type seeCourse } from "@zoonk/core/teams/lessons/see-course";
import { type WorkNeed } from "@zoonk/core/teams/work/work-facts";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { ClockIcon, FileSignatureIcon, type LucideIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { CountIt } from "./count-it";

type SeenCourse = z.output<typeof seeCourse.output>;
type Lesson = SeenCourse["lessons"][number];
type InCompany = { company: string };

/** Who gave it, by when and how long it is, or the day it was finished. */
export function CourseFacts({
  doneOn,
  dueOn,
  givenBy,
  lessons,
  today,
}: Pick<SeenCourse, "doneOn" | "dueOn" | "givenBy" | "lessons" | "today">) {
  const t = useExtracted();
  const words = useDayWords(today);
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
      {lessons.length > 0 && <span>{t("{minutes} min", { minutes: String(minutes) })}</span>}
    </>
  );
}

function LessonMark({
  isDone,
  isKnown = false,
  isNext,
}: {
  isDone: boolean;
  isKnown?: boolean;
  isNext: boolean;
}) {
  const t = useExtracted();

  if (isDone) {
    return (
      <StatusMark
        label={t({
          description:
            "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
          id: "studyItemDone",
          message: "Done",
        })}
        status="done"
      />
    );
  }

  if (isKnown) {
    return (
      <StatusMark
        label={t({
          description:
            "A lesson of a course at work that somebody doesn't need: their practice showed they know it.",
          message: "You know this",
        })}
        status="skipped"
      />
    );
  }

  return isNext ? (
    <StatusMark label={t("Up next")} status="next" />
  ) : (
    <StatusMark label={t("Coming up")} status="todo" />
  );
}

function LessonRow({
  givenId,
  company,
  isNext,
  lesson: { id, isDone, isKnown, isWritten, minutes, title },
}: InCompany & { givenId: string; isNext: boolean; lesson: Lesson }) {
  const t = useExtracted();

  const row = (
    <>
      <ListRowLeading>
        <LessonMark isDone={isDone} isKnown={isKnown} isNext={isNext} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        {isWritten
          ? t("{minutes} min", { minutes: String(minutes) })
          : t({
              description: "At the end of a lesson's row: somebody is still writing it.",
              message: "Soon",
            })}
      </ListRowTrailing>
    </>
  );

  return isWritten ? (
    <ListRowLink href={getLessonPath({ company, givenId, lessonId: id })}>{row}</ListRowLink>
  ) : (
    <ListRow>{row}</ListRow>
  );
}

const ASKED = [
  "time",
  "signature",
  "inPerson",
  "signedSheet",
] as const satisfies readonly WorkNeed[];

/** What the course asks for besides its lessons. */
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

/** What they go on with: one their practice showed they know is only there to open. */
function findNext(lessons: readonly Lesson[]) {
  return lessons.find(({ isDone, isKnown }) => !isDone && !isKnown);
}

function isBegun(lessons: readonly Lesson[]): boolean {
  return lessons.some(({ isDone, isStarted }) => isDone || isStarted);
}

/** Its lessons in order, and what it asks for besides. */
export function GivenCourse({ company, ...course }: InCompany & SeenCourse) {
  const { canCountAlone, givenId, lessons, practice, title, waitsFor } = course;
  const next = findNext(lessons);
  // It opens the course, until somebody goes on with the lessons first.
  const isPracticeNext = practice !== null && !practice.isDone && (!next || !isBegun(lessons));

  return (
    <>
      {canCountAlone && <CountIt company={company} givenId={givenId} title={title} />}
      <ListGroup>
        {practice && <PracticeRow company={company} isNext={isPracticeNext} practice={practice} />}
        {lessons.map((lesson) => (
          <LessonRow
            company={company}
            givenId={givenId}
            isNext={!isPracticeNext && lesson.id === next?.id}
            key={lesson.id}
            lesson={lesson}
          />
        ))}
        <AskedRows company={company} givenId={givenId} waitsFor={waitsFor} />
      </ListGroup>
    </>
  );
}

/** Goes straight on where they left it. Nothing when there's nothing left to open. */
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
    lessonId: next?.isWritten ? next.id : null,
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
