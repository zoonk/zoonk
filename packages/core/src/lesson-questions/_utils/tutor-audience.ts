import "server-only";
import { type Goal, type LessonQuestion, type TransactionClient } from "@zoonk/db";
import { getLessonAudience } from "../../library/content-country";
import { parsePlanChangePayload } from "../../plans/_utils/plan-change-payload";

type AudienceQuestion = Pick<LessonQuestion, "goalId" | "threadId">;

type ScreenCourse = { id: string | null; practitioner: boolean };

type AudienceGoal = Pick<
  Goal,
  "audience" | "audienceChoice" | "audienceJudgedPractitioner" | "primaryCourseId"
>;

type AudienceSwitch = { audience: "general" | "practitioner"; id: string; open: boolean };

export type TutorAudience = {
  /** The answer is written for someone who works in the field. */
  practitioner: boolean;
  /** Written at practitioner depth on a screen written for everyone, so it's never shared. */
  private: boolean;
  /** The goal's open proposal to change who its lessons are written for. */
  switchId: string | null;
};

const audienceCourseSelect = { audience: true, id: true } as const;

/** Where the thread's screen sits: the course its lesson or chapter belongs to, or an item's skill. */
async function findScreenCourse({
  threadId,
  transaction,
}: {
  threadId: string;
  transaction: TransactionClient;
}): Promise<ScreenCourse | null> {
  const thread = await transaction.lessonQuestionThread.findUnique({
    select: {
      chapter: { select: { homeCourse: { select: audienceCourseSelect } } },
      item: { select: { skill: { select: { audience: true } } } },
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

    return { id: course?.id ?? null, practitioner: audience === "practitioner" };
  }

  const chapterCourse = thread?.chapter?.homeCourse;

  if (chapterCourse) {
    return { id: chapterCourse.id, practitioner: chapterCourse.audience === "practitioner" };
  }

  return thread?.item
    ? { id: null, practitioner: thread.item.skill.audience === "practitioner" }
    : null;
}

/** The plan's latest proposal to change its audience that the learner answered or still can. */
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

/** The open switch to show under this question's answer, read again when the answer is saved. */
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

/**
 * A plan built for everyone whose learner seems to work in its field: the judge says so or a
 * switch to practitioner lessons waits for their answer. Declining that switch, or choosing
 * general, ends it.
 */
function leansPractitioner({
  audienceSwitch,
  goal,
}: {
  audienceSwitch: AudienceSwitch | null;
  goal: AudienceGoal;
}): boolean {
  if (goal.audience === "practitioner") {
    return false;
  }

  if (audienceSwitch?.audience === "practitioner") {
    return audienceSwitch.open;
  }

  return goal.audienceChoice === null
    ? goal.audienceJudgedPractitioner === true
    : goal.audienceChoice === "practitioner";
}

function decide({
  audienceSwitch,
  goal,
  screen,
}: {
  audienceSwitch: AudienceSwitch | null;
  goal: AudienceGoal | null;
  screen: ScreenCourse | null;
}): Omit<TutorAudience, "switchId"> {
  const leans = goal ? leansPractitioner({ audienceSwitch, goal }) : false;

  if (!screen) {
    return { practitioner: goal?.audience === "practitioner" || leans, private: false };
  }

  if (screen.practitioner) {
    return { practitioner: true, private: false };
  }

  const inField = screen.id !== null && screen.id === goal?.primaryCourseId;

  return inField && leans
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
    findScreenCourse({ threadId: question.threadId, transaction }),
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

  return {
    ...decide({ audienceSwitch, goal, screen }),
    switchId: await toShownSwitch({ audienceSwitch, threadId: question.threadId, transaction }),
  };
}
