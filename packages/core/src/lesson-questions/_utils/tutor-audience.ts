import "server-only";
import { type Goal, type LessonQuestion, type TransactionClient, asc } from "@zoonk/db";
import { getLessonAudience } from "../../library/content-country";

type AudienceQuestion = Pick<LessonQuestion, "goalId" | "threadId">;

type Screen = { practitioner: boolean } & ({ courseId: string | null } | { skillId: string });

type AudienceGoal = Pick<
  Goal,
  "audience" | "audienceChoice" | "audienceJudgedPractitioner" | "primaryCourseId"
>;

export type TutorAudience = {
  practitioner: boolean;
  /** Written at practitioner depth on a screen written for everyone, so it's never shared. */
  private: boolean;
};

const audienceCourseSelect = { columns: { audience: true, id: true } } as const;

async function findScreen({
  threadId,
  transaction,
}: {
  threadId: string;
  transaction: TransactionClient;
}): Promise<Screen | null> {
  const thread = await transaction.query.lessonQuestionThreads.findFirst({
    columns: {},
    where: { id: threadId },
    with: {
      chapter: { columns: {}, with: { homeCourse: { ...audienceCourseSelect } } },
      item: { columns: { skillId: true }, with: { skill: { columns: { audience: true } } } },
      libraryLesson: {
        columns: {},
        with: {
          homeChapter: { columns: {}, with: { homeCourse: { ...audienceCourseSelect } } },
          skills: {
            columns: {},
            limit: 1,
            orderBy: (row) => [asc(row.lessonId), asc(row.skillId)],
            with: { skill: { columns: { audience: true } } },
          },
        },
      },
    },
  });

  if (thread?.libraryLesson) {
    const course = thread.libraryLesson.homeChapter?.homeCourse;
    const audience = getLessonAudience({ course, skill: thread.libraryLesson.skills[0]?.skill });

    return { courseId: course?.id ?? null, practitioner: audience === "practitioner" };
  }

  const chapterCourse = thread?.chapter?.homeCourse;

  if (chapterCourse) {
    return { courseId: chapterCourse.id, practitioner: chapterCourse.audience === "practitioner" };
  }

  return thread?.item
    ? { practitioner: thread.item.skill.audience === "practitioner", skillId: thread.item.skillId }
    : null;
}

function leansPractitioner(goal: AudienceGoal): boolean {
  if (goal.audienceChoice) {
    return goal.audienceChoice === "practitioner";
  }

  return goal.audience === "practitioner" || goal.audienceJudgedPractitioner === true;
}

async function isInField({
  courseId,
  screen,
  transaction,
}: {
  courseId: string;
  screen: Screen;
  transaction: TransactionClient;
}): Promise<boolean> {
  if ("courseId" in screen) {
    return screen.courseId === courseId;
  }

  const membership = await transaction.query.chapterSkills.findFirst({
    columns: { skillId: true },
    where: {
      chapter: { OR: [{ homeCourseId: courseId }, { courses: { courseId } }] },
      skillId: screen.skillId,
    },
  });

  return Boolean(membership);
}

async function decide({
  goal,
  screen,
  transaction,
}: {
  goal: AudienceGoal | null;
  screen: Screen | null;
  transaction: TransactionClient;
}): Promise<TutorAudience> {
  if (!screen) {
    return { practitioner: goal ? leansPractitioner(goal) : false, private: false };
  }

  if (screen.practitioner) {
    return { practitioner: true, private: false };
  }

  const privatePractitioner =
    goal?.primaryCourseId &&
    goal.audience !== "practitioner" &&
    leansPractitioner(goal) &&
    (await isInField({ courseId: goal.primaryCourseId, screen, transaction }));

  return privatePractitioner
    ? { practitioner: true, private: true }
    : { practitioner: false, private: false };
}

/**
 * The one place that decides who the tutor writes for and whether a screen's answer can be shared:
 * the screen's course decides, except that an in-field screen of a plan built for everyone gets a
 * private practitioner answer while its learner leans practitioner.
 */
export async function decideTutorAudience({
  question,
  transaction,
}: {
  question: AudienceQuestion;
  transaction: TransactionClient;
}): Promise<TutorAudience> {
  const { goalId } = question;

  const [screen, goal] = await Promise.all([
    findScreen({ threadId: question.threadId, transaction }),
    goalId
      ? transaction.query.goals.findFirst({
          columns: {
            audience: true,
            audienceChoice: true,
            audienceJudgedPractitioner: true,
            primaryCourseId: true,
          },
          where: { id: goalId },
        })
      : null,
  ]);

  return decide({ goal: goal ?? null, screen, transaction });
}
