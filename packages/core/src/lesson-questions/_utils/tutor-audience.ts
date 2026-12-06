import "server-only";
import { type Goal, type LessonQuestion, type TransactionClient } from "@zoonk/db";
import { getLessonAudience } from "../../library/content-country";
import { parsePlanChangePayload } from "../../plans/_utils/plan-change-payload";

type AudienceQuestion = Pick<LessonQuestion, "goalId" | "threadId">;

type Screen = { practitioner: boolean } & ({ courseId: string | null } | { skillId: string });

type AudienceGoal = Pick<
  Goal,
  "audience" | "audienceChoice" | "audienceJudgedPractitioner" | "primaryCourseId"
>;

type AudienceSwitch = { audience: "general" | "practitioner"; id: string; open: boolean };

export type TutorAudience = {
  practitioner: boolean;
  /** Written at practitioner depth on a screen written for everyone, so it's never shared. */
  private: boolean;
  switchId: string | null;
};

const audienceCourseSelect = { audience: true, id: true } as const;

async function findScreen({
  threadId,
  transaction,
}: {
  threadId: string;
  transaction: TransactionClient;
}): Promise<Screen | null> {
  const thread = await transaction.lessonQuestionThread.findUnique({
    select: {
      chapter: { select: { homeCourse: { select: audienceCourseSelect } } },
      item: { select: { skill: { select: { audience: true } }, skillId: true } },
      libraryLesson: {
        select: {
          homeChapter: { select: { homeCourse: { select: audienceCourseSelect } } },
          skills: { select: { skill: { select: { audience: true } } }, take: 1 },
        },
      },
    },
    where: { id: threadId },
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

async function findAudienceSwitch({
  goalId,
  transaction,
}: {
  goalId: string;
  transaction: TransactionClient;
}): Promise<AudienceSwitch | null> {
  const change = await transaction.planChange.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, payload: true, status: true },
    where: {
      payload: { array_contains: [{ kind: "setAudience" }], path: ["operations"] },
      plan: { goalId },
      status: { in: ["proposed", "declined"] },
    },
  });

  const operation = change
    ? parsePlanChangePayload(change.payload).operations.find((item) => item.kind === "setAudience")
    : undefined;

  return change && operation
    ? { audience: operation.audience, id: change.id, open: change.status === "proposed" }
    : null;
}

/** An open switch shows under the first answer in a thread after it's proposed, not under every one. */
async function toShownSwitch({
  audienceSwitch,
  threadId,
  transaction,
}: {
  audienceSwitch: AudienceSwitch | null;
  threadId: string;
  transaction: TransactionClient;
}): Promise<string | null> {
  if (!audienceSwitch?.open) {
    return null;
  }

  const shown = await transaction.lessonQuestion.findFirst({
    select: { id: true },
    where: { planChangeId: audienceSwitch.id, threadId },
  });

  return shown ? null : audienceSwitch.id;
}

export async function findAudienceSwitchToShow({
  question,
  transaction,
}: {
  question: AudienceQuestion;
  transaction: TransactionClient;
}): Promise<string | null> {
  const audienceSwitch = question.goalId
    ? await findAudienceSwitch({ goalId: question.goalId, transaction })
    : null;

  return toShownSwitch({ audienceSwitch, threadId: question.threadId, transaction });
}

function leansPractitioner({
  audienceSwitch,
  goal,
}: {
  audienceSwitch: AudienceSwitch | null;
  goal: AudienceGoal;
}): boolean {
  if (goal.audienceChoice) {
    return goal.audienceChoice === "practitioner";
  }

  if (goal.audience === "practitioner") {
    return true;
  }

  if (audienceSwitch?.audience === "practitioner") {
    return audienceSwitch.open;
  }

  return goal.audienceJudgedPractitioner === true;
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

  const membership = await transaction.chapterSkill.findFirst({
    select: { skillId: true },
    where: {
      chapter: { OR: [{ homeCourseId: courseId }, { courses: { some: { courseId } } }] },
      skillId: screen.skillId,
    },
  });

  return membership !== null;
}

async function decide({
  audienceSwitch,
  goal,
  screen,
  transaction,
}: {
  audienceSwitch: AudienceSwitch | null;
  goal: AudienceGoal | null;
  screen: Screen | null;
  transaction: TransactionClient;
}): Promise<Omit<TutorAudience, "switchId">> {
  if (!screen) {
    return {
      practitioner: goal ? leansPractitioner({ audienceSwitch, goal }) : false,
      private: false,
    };
  }

  if (screen.practitioner) {
    return { practitioner: true, private: false };
  }

  const privatePractitioner =
    goal?.primaryCourseId &&
    goal.audience !== "practitioner" &&
    leansPractitioner({ audienceSwitch, goal }) &&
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

  const [screen, goal, audienceSwitch] = await Promise.all([
    findScreen({ threadId: question.threadId, transaction }),
    goalId
      ? transaction.goal.findUnique({
          select: {
            audience: true,
            audienceChoice: true,
            audienceJudgedPractitioner: true,
            primaryCourseId: true,
          },
          where: { id: goalId },
        })
      : null,
    goalId ? findAudienceSwitch({ goalId, transaction }) : null,
  ]);

  const [audience, switchId] = await Promise.all([
    decide({ audienceSwitch, goal, screen, transaction }),
    toShownSwitch({ audienceSwitch, threadId: question.threadId, transaction }),
  ]);

  return { ...audience, switchId };
}
