import "server-only";
import { type Goal, type LessonQuestion, type TransactionClient, and, or } from "@zoonk/db";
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

async function findScreen({
  threadId,
  transaction,
}: {
  threadId: string;
  transaction: TransactionClient;
}): Promise<Screen | null> {
  const thread = await transaction.orm.public.LessonQuestionThread.where({ id: threadId })
    .select("id")
    .include("chapter", (chapter) =>
      chapter.select("id").include("homeCourse", (course) => course.select("audience", "id")),
    )
    .include("item", (item) =>
      item.select("skillId").include("skill", (skill) => skill.select("audience")),
    )
    .include("libraryLesson", (lesson) =>
      lesson
        .select("id")
        .include("homeChapter", (chapter) =>
          chapter.select("id").include("homeCourse", (course) => course.select("audience", "id")),
        )
        .include("skills", (skills) =>
          skills
            .limit(1)
            .select("skillId")
            .include("skill", (skill) => skill.select("audience")),
        ),
    )
    .first();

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
    ? { practitioner: thread.item.skill?.audience === "practitioner", skillId: thread.item.skillId }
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

  const membership = await transaction.orm.public.ChapterSkill.where((chapterSkill) =>
    and(
      chapterSkill.chapter.some((chapter) =>
        or(
          chapter.homeCourseId.eq(courseId),
          chapter.courses.some((course) => course.courseId.eq(courseId)),
        ),
      ),
      chapterSkill.skillId.eq(screen.skillId),
    ),
  )
    .select("skillId")
    .first();

  return membership !== null;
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
      ? transaction.orm.public.Goal.where({ id: goalId })
          .select("audience", "audienceChoice", "audienceJudgedPractitioner", "primaryCourseId")
          .first()
      : null,
  ]);

  return decide({ goal, screen, transaction });
}
