import { type Goal, type StudySession, type StudySessionBlock, prisma } from "@zoonk/db";
import { toUTCMidnight } from "@zoonk/utils/date";
import { getDateInTimeZone, isValidTimeZone } from "@zoonk/utils/time-zone";
import { type FixtureAttrs } from "./_utils/fixture-attrs";
import { goalFixture, planFixture, planItemFixture, plannedSkills } from "./goals";
import { learningProfileFixture } from "./learning-profiles";
import { libraryChapterFixture } from "./library-chapters";
import { chapterLessonFixture, lessonSkillFixture, libraryLessonFixture } from "./library-lessons";
import { choiceItemContent, itemFixture, skillFixture } from "./skills";

export async function studySessionFixture(
  attrs: FixtureAttrs<StudySession, "missions"> & Pick<StudySession, "userId">,
) {
  const { missions = { picks: [], version: 1 }, ...data } = attrs;

  return prisma.studySession.create({
    data: { localDate: toUTCMidnight(new Date()), missions, ...data },
  });
}

/** A completed block keeps the day it was finished on in its goal's zone, as core saves it. */
async function getFinishedOn({
  completedAt,
  createdAt,
  finishedOn,
  sessionId,
  status,
}: Pick<StudySessionBlock, "sessionId"> &
  Partial<
    Pick<StudySessionBlock, "completedAt" | "createdAt" | "finishedOn" | "status">
  >): Promise<Date | null> {
  if (finishedOn !== undefined || status !== "completed") {
    return finishedOn ?? null;
  }

  const session = await prisma.studySession.findUniqueOrThrow({
    select: { goal: { select: { timezone: true } } },
    where: { id: sessionId },
  });

  const zone = session.goal?.timezone;
  const timeZone = zone && isValidTimeZone(zone) ? zone : "UTC";

  return getDateInTimeZone({ date: completedAt ?? createdAt ?? new Date(), timeZone });
}

/**
 * A block as the product makes it now, laying out its own option order unless the payload says
 * `shufflesOptions: undefined`. Tests that add several blocks in parallel should pass positions.
 */
export async function studySessionBlockFixture(
  attrs: FixtureAttrs<StudySessionBlock, "payload"> & Pick<StudySessionBlock, "sessionId">,
) {
  const [position, finishedOn] = await Promise.all([
    attrs.position ?? prisma.studySessionBlock.count({ where: { sessionId: attrs.sessionId } }),
    getFinishedOn(attrs),
  ]);

  const { payload = {} } = attrs;

  const madeNow =
    typeof payload === "object" &&
    payload !== null &&
    !Array.isArray(payload) &&
    !("shufflesOptions" in payload)
      ? { separatesMatches: true, ...payload, shufflesOptions: true }
      : payload;

  // A stop's block is active from its start: no learner reaches a block that is still pending.
  return prisma.studySessionBlock.create({
    data: { kind: "learn", status: "active", ...attrs, finishedOn, payload: madeNow, position },
  });
}

/** Leaves the plan for `layOutPlanFixture` to lay out. */
export async function studySessionPlanFixture({
  goal,
  itemsPerSkill = 3,
  lessons = 3,
}: {
  goal: Goal;
  itemsPerSkill?: number;
  lessons?: number;
}) {
  const skills = await Promise.all(
    Array.from({ length: lessons }, (_, index) => skillFixture({ name: `Skill ${index + 1}` })),
  );

  const plan = await planFixture({
    goalId: goal.id,
    graph: { skills: plannedSkills(skills) },
    phases: [{ name: "Basics" }, { name: "Practice" }],
  });

  const lessonRows = await Promise.all(
    skills.map((_, index) =>
      libraryLessonFixture({ canDo: `You'll do thing ${index + 1}`, title: `Lesson ${index + 1}` }),
    ),
  );

  const [planItems, items] = await Promise.all([
    Promise.all(
      lessonRows.map((lesson, position) =>
        planItemFixture({
          kind: "lesson",
          lessonId: lesson.id,
          phase: 0,
          planId: plan.id,
          position,
          skillId: skills[position]?.id ?? null,
          titleSnapshot: lesson.title,
        }),
      ),
    ),
    Promise.all(
      skills.flatMap((skill) =>
        Array.from({ length: itemsPerSkill }, () =>
          itemFixture({ content: choiceItemContent(), skillId: skill.id }),
        ),
      ),
    ),
    Promise.all(
      lessonRows.map((lesson, index) =>
        lessonSkillFixture({ lessonId: lesson.id, skillId: skills[index]?.id ?? "" }),
      ),
    ),
  ]);

  return { goal, items, lessons: lessonRows, plan, planItems, skills };
}

export async function unplannedCheckpointFixture({ userId }: { userId: string }) {
  const goal = await goalFixture({ timezone: "UTC", userId });

  const [plan, chapter, skill] = await Promise.all([
    planFixture({ goalId: goal.id, phases: [] }),
    libraryChapterFixture({ title: "Basics chapter 1" }),
    skillFixture({ name: "Planned checkpoint skill" }),
    learningProfileFixture({ activeGoalId: goal.id, userId }),
  ]);

  const lessons = await Promise.all(
    Array.from({ length: 4 }, async (_, position) => {
      const lesson = await libraryLessonFixture({ estimatedMinutes: 3, homeChapterId: chapter.id });

      await Promise.all([
        chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position }),
        lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
      ]);

      return lesson;
    }),
  );

  return {
    chapter,
    goal,
    graph: {
      phases: [{ milestone: "Can do Basics", name: "Basics" }],
      skills: [
        { area: null, lessons: 4, name: skill.name, phase: 0, skillId: skill.id, weight: null },
      ],
    },
    lessons,
    plan,
    skill,
  };
}
