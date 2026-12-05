import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { OUTLINE_AHEAD_DAYS } from "../../lookahead/outline-ahead";
import { unplannedGoalFixture } from "../../plans/_test-utils/plan-library";
import { readSelectedItemFacts } from "../../plans/_utils/selected-item-contract";
import { createGoalPlan } from "../../plans/create-goal-plan";
import { daysBetween, fromIsoDate, toIsoDate } from "../../plans/planner/plan-calendar";
import { DEFAULT_LESSON_MINUTES } from "../../plans/planner/plan-units";
import { getRequestProgressDateContext } from "../../progress/get-request-date-context";
import { replanGoalsWaitingOnSkills } from "./replan-waiting-goals";
import { listSkillExtensions, planSkillExtensions } from "./skill-extensions";
import { tagTeachingChapters } from "./teaching-chapters";

const NOW = new Date("2020-09-28T12:00:00Z");
const NEXT_WEEK = new Date("2020-10-05T00:00:00Z");

const SKILL_LESSONS = 20;
const OUTLINED_LESSONS = 5;

async function addChapter({
  courseId,
  lessons,
  position,
  skillId,
  title,
  tools = [],
}: {
  courseId: string;
  lessons: number;
  position: number;
  skillId: string;
  title: string;
  tools?: { essential: boolean; name: string }[];
}) {
  const chapter = await libraryChapterFixture({
    language: "pt",
    targetLanguage: "en",
    title,
    tools,
  });

  const created = await Promise.all(
    Array.from({ length: lessons }, (_, index) =>
      libraryLessonFixture({
        estimatedMinutes: DEFAULT_LESSON_MINUTES,
        homeChapterId: chapter.id,
        language: "pt",
        targetLanguage: "en",
        title: `${title} ${index + 1}`,
      }),
    ),
  );

  await Promise.all([
    courseChapterFixture({ chapterId: chapter.id, courseId, level: "beginner", position }),
    prisma.chapterSkill.create({ data: { chapterId: chapter.id, skillId } }),
    ...created.map((lesson, index) =>
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: index }),
    ),
  ]);

  return chapter;
}

async function courseSetup() {
  const [course, skill] = await Promise.all([
    courseFixture({ language: "pt", targetLanguage: "en", title: "Inglês" }),
    skillFixture({
      description: "Falar sobre empregos anteriores.",
      language: "pt",
      name: `Descrever experiência profissional ${crypto.randomUUID()}`,
      targetLanguage: "en",
    }),
  ]);

  const chapter = await addChapter({
    courseId: course.id,
    lessons: OUTLINED_LESSONS,
    position: 0,
    skillId: skill.id,
    title: "Candidaturas e entrevistas",
  });

  return { chapter, course, skill };
}

async function setup({ dailyMinutes = 30 }: { dailyMinutes?: number } = {}) {
  const [user, { chapter, course, skill }] = await Promise.all([userFixture(), courseSetup()]);

  const { goal, plan } = await unplannedGoalFixture({
    dailyMinutes,
    details: { answered: ["reason", "level", "targetDate", "buddy", "placement", "schedule"] },
    kind: "language",
    language: "pt",
    primaryCourseId: course.id,
    settings: { startDate: "2020-09-28" },
    targetLanguage: "en",
    userId: user.id,
  });

  mockSession(user.id);

  await createGoalPlan({
    goalId: goal.id,
    graph: {
      phases: [{ milestone: null, name: "Trabalho" }],
      skills: [
        {
          area: "Inglês",
          courseIds: [course.id],
          lessons: SKILL_LESSONS,
          name: skill.name,
          phase: 0,
          skillId: skill.id,
          weight: null,
        },
      ],
    },
  });

  return { chapter, course, goal, plan, skill, user };
}

async function learnSetup(skills: { lessons: number; outlined: number }[]) {
  const [user, course, ...created] = await Promise.all([
    userFixture(),
    courseFixture({ title: "Quantum physics" }),
    ...skills.map((_, index) =>
      skillFixture({ name: `Quantum skill ${index + 1} ${crypto.randomUUID()}` }),
    ),
  ]);

  await Promise.all(
    skills.map((spec, index) =>
      addChapter({
        courseId: course.id,
        lessons: spec.outlined,
        position: index,
        skillId: created[index]?.id ?? "",
        title: `Quantum chapter ${index + 1}`,
      }),
    ),
  );

  const { goal, plan } = await unplannedGoalFixture({
    dailyMinutes: 30,
    kind: "learn",
    primaryCourseId: course.id,
    settings: { startDate: "2020-09-28" },
    userId: user.id,
  });

  mockSession(user.id);

  await createGoalPlan({
    goalId: goal.id,
    graph: {
      phases: [{ milestone: null, name: "Foundations" }],
      skills: skills.map((spec, index) => ({
        area: "Quantum physics",
        courseIds: [course.id],
        lessons: spec.lessons,
        name: created[index]?.name ?? "",
        phase: 0,
        skillId: created[index]?.id ?? "",
        weight: null,
      })),
    },
  });

  return { course, goal, plan, skills: created };
}

function planItems(planId: string) {
  return prisma.planItem.findMany({ orderBy: { position: "asc" }, where: { planId } });
}

describe("skill extensions", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);

    vi.mocked(getRequestProgressDateContext).mockResolvedValue({
      currentDate: new Date("2020-09-28T00:00:00Z"),
      currentInstant: NOW,
      timeZone: "UTC",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks for the next chapter of a skill whose stand-in is due soon, in its course and band", async () => {
    const { chapter, course, goal, skill } = await setup();

    await expect(
      listSkillExtensions({ days: OUTLINE_AHEAD_DAYS, goalId: goal.id }),
    ).resolves.toStrictEqual([
      {
        bands: [
          {
            extend: [
              {
                afterChapterId: chapter.id,
                lessons: SKILL_LESSONS - OUTLINED_LESSONS,
                skill: {
                  area: "Inglês",
                  description: skill.description,
                  id: skill.id,
                  key: skill.id,
                  name: skill.name,
                },
              },
            ],
            level: "beginner",
            skills: [],
            withToolChapters: true,
          },
        ],
        courseId: course.id,
        scope: {
          exams: [],
          generalGoal: "Inglês",
          language: "pt",
          ownerId: null,
          targetLanguage: "en",
        },
      },
    ]);
  });

  it("sizes a quantum-like learn goal from the graph and asks one run for its course", async () => {
    const { course, goal, plan, skills } = await learnSetup([
      { lessons: 30, outlined: 5 },
      { lessons: 40, outlined: 6 },
      { lessons: 25, outlined: 4 },
    ]);

    const items = await planItems(plan.id);
    const standIns = items.filter((item) => item.kind === "lesson" && !item.lessonId);

    expect(standIns.map((item) => item.skillId)).toStrictEqual(skills.map((skill) => skill.id));

    const firstDay = (item: (typeof standIns)[number]) =>
      readSelectedItemFacts(item.facts)?.days?.at(0)?.[0] ?? item.scheduledFor?.toISOString() ?? "";

    const soon = standIns
      .filter((item) => firstDay(item).slice(0, 10) <= "2020-10-12")
      .map((item) => item.skillId);

    const requests = await listSkillExtensions({ days: OUTLINE_AHEAD_DAYS, goalId: goal.id });

    expect(requests.map((request) => request.courseId)).toStrictEqual([course.id]);
    expect(requests[0]?.bands).toHaveLength(1);

    expect(requests[0]?.bands[0]?.extend?.map((extension) => extension.skill.id)).toStrictEqual(
      soon,
    );

    expect(soon.length).toBeGreaterThan(0);
    expect(soon).not.toContain(skills[2]?.id);
  });

  it("asks for the next chapter of each situation a unit's shared first chapter starts", async () => {
    const [user, course, ...skills] = await Promise.all([
      userFixture(),
      courseFixture({ language: "pt", targetLanguage: "en", title: "Inglês" }),
      ...["Cumprimentar entrevistadores", "Apresentar sua trajetória"].map((name) =>
        skillFixture({
          language: "pt",
          name: `${name} ${crypto.randomUUID()}`,
          targetLanguage: "en",
        }),
      ),
    ]);

    const chapter = await addChapter({
      courseId: course.id,
      lessons: OUTLINED_LESSONS,
      position: 0,
      skillId: skills[0]?.id ?? "",
      title: "Abertura da entrevista",
    });

    await prisma.chapterSkill.create({
      data: { chapterId: chapter.id, skillId: skills[1]?.id ?? "" },
    });

    const { goal, plan } = await unplannedGoalFixture({
      dailyMinutes: 30,
      kind: "language",
      language: "pt",
      primaryCourseId: course.id,
      settings: { startDate: "2020-09-28" },
      targetLanguage: "en",
      userId: user.id,
    });

    mockSession(user.id);

    await createGoalPlan({
      goalId: goal.id,
      graph: {
        phases: [{ milestone: null, name: "Entrevista" }],
        skills: skills.map((skill) => ({
          area: "Inglês",
          courseIds: [course.id],
          lessons: 8,
          name: skill.name,
          phase: 0,
          skillId: skill.id,
          weight: null,
        })),
      },
    });

    const items = await planItems(plan.id);

    expect(
      items
        .filter((item) => item.kind === "lesson" && !item.lessonId)
        .map((item) => item.skillId ?? "")
        .toSorted((a, b) => a.localeCompare(b)),
    ).toStrictEqual(skills.map((skill) => skill.id).toSorted((a, b) => a.localeCompare(b)));

    const requests = await listSkillExtensions({ days: OUTLINE_AHEAD_DAYS, goalId: goal.id });

    expect(
      requests[0]?.bands[0]?.extend?.map((extension) => [extension.skill.id, extension.lessons]),
    ).toStrictEqual([
      [skills[0]?.id, 5],
      [skills[1]?.id, 6],
    ]);
  });

  it("gives a skill only a few lessons short neither a stand-in nor a next chapter", async () => {
    const { goal, plan } = await learnSetup([{ lessons: 8, outlined: 5 }]);
    const items = await planItems(plan.id);

    expect(items.filter((item) => item.kind === "lesson" && !item.lessonId)).toStrictEqual([]);

    await expect(
      listSkillExtensions({ days: OUTLINE_AHEAD_DAYS, goalId: goal.id }),
    ).resolves.toStrictEqual([]);
  });

  it("asks for the next chapter while another outline is writing the course", async () => {
    const { chapter, course, goal, skill } = await setup();

    await prisma.course.update({ data: { outlineStatus: "running" }, where: { id: course.id } });

    const requests = await listSkillExtensions({ days: OUTLINE_AHEAD_DAYS, goalId: goal.id });

    expect(
      requests.flatMap((request) =>
        request.bands.flatMap((band) =>
          (band.extend ?? []).map((extension) => [
            request.courseId,
            extension.skill.id,
            extension.afterChapterId,
          ]),
        ),
      ),
    ).toStrictEqual([[course.id, skill.id, chapter.id]]);
  });

  it("asks for a long stand-in's next chapter from its first day, not the last one it spans", async () => {
    const { goal, plan, skill } = await setup({ dailyMinutes: 5 });
    const items = await planItems(plan.id);
    const standIn = items.find((item) => item.kind === "lesson" && !item.lessonId);
    const days = readSelectedItemFacts(standIn?.facts)?.days ?? [];

    expect(days.length).toBeGreaterThan(1);

    const today = fromIsoDate(toIsoDate(NOW));
    const firstDay = daysBetween(today, fromIsoDate(days[0]![0]));
    const lastDay = daysBetween(today, fromIsoDate(days.at(-1)![0]));

    expect(firstDay).toBeGreaterThan(0);
    expect(lastDay).toBeGreaterThan(firstDay);

    const [soon, beforeStart] = await Promise.all([
      listSkillExtensions({ days: firstDay, goalId: goal.id }),
      listSkillExtensions({ days: firstDay - 1, goalId: goal.id }),
    ]);

    expect(soon.flatMap((need) => need.bands.flatMap((band) => band.extend ?? []))).toStrictEqual([
      expect.objectContaining({ skill: expect.objectContaining({ id: skill.id }) }),
    ]);

    expect(beforeStart).toStrictEqual([]);
  });

  it("sizes the next chapter to the plan's stand-in, capped, after the chapters so far", async () => {
    const { chapter, course, skill } = await courseSetup();
    const ref = { description: skill.description, id: skill.id, key: skill.id, name: skill.name };

    const [capped, small, none] = await Promise.all(
      [15, 5, 0].map((lessons) =>
        planSkillExtensions({
          courseId: course.id,
          extensions: [{ lessons, skill: ref }],
          ownerId: null,
        }),
      ),
    );

    expect(capped).toStrictEqual([
      {
        afterChapterId: chapter.id,
        chapters: [
          {
            chapterId: chapter.id,
            lessons: Array.from(
              { length: OUTLINED_LESSONS },
              (_, index) => `Candidaturas e entrevistas ${index + 1}`,
            ),
            title: "Candidaturas e entrevistas",
          },
        ],
        lessons: 10,
        level: "beginner",
        skill: ref,
      },
    ]);

    expect(small?.map((plan) => plan.lessons)).toStrictEqual([5]);
    expect(none).toStrictEqual([]);
  });

  it("drops an ask for a skill's next chapter once a later band chapter is found to teach it", async () => {
    const [{ chapter, course, skill }, other] = await Promise.all([
      courseSetup(),
      skillFixture({ language: "pt", name: `Negociar salário ${crypto.randomUUID()}` }),
    ]);

    const later = await addChapter({
      courseId: course.id,
      lessons: 3,
      position: 1,
      skillId: other.id,
      title: "Negociação de salário",
    });

    await tagTeachingChapters({
      courseId: course.id,
      tags: [{ chapterId: later.id, skillIds: [skill.id] }],
    });

    const ref = { description: skill.description, id: skill.id, key: skill.id, name: skill.name };

    await expect(
      planSkillExtensions({
        courseId: course.id,
        extensions: [{ afterChapterId: chapter.id, lessons: 12, skill: ref }],
        ownerId: null,
      }),
    ).resolves.toStrictEqual([]);
  });

  it("keeps a goal without tools asking for a skill's next chapter after another learner gets one needing a tool", async () => {
    const { chapter, course, skill } = await courseSetup();
    const ref = { description: skill.description, id: skill.id, key: skill.id, name: skill.name };

    await addChapter({
      courseId: course.id,
      lessons: 4,
      position: 1,
      skillId: skill.id,
      title: "Entrevistas gravadas no editor de vídeo",
      tools: [{ essential: true, name: "Editor de vídeo" }],
    });

    await expect(
      planSkillExtensions({
        courseId: course.id,
        extensions: [{ afterChapterId: chapter.id, lessons: 5, skill: ref }],
        ownerId: null,
        withToolChapters: false,
      }),
    ).resolves.toMatchObject([
      { afterChapterId: chapter.id, chapters: [{ title: chapter.title }], lessons: 5 },
    ]);
  });

  it("keeps asking for a skill's next chapter when the later chapter's lessons were set aside", async () => {
    const { chapter, course, skill } = await courseSetup();
    const ref = { description: skill.description, id: skill.id, key: skill.id, name: skill.name };

    const later = await addChapter({
      courseId: course.id,
      lessons: 4,
      position: 1,
      skillId: skill.id,
      title: "Entrevistas com perguntas situacionais",
    });

    await prisma.lesson.updateMany({
      data: { setAsideAt: new Date() },
      where: { homeChapterId: later.id },
    });

    await expect(
      planSkillExtensions({
        courseId: course.id,
        extensions: [{ afterChapterId: chapter.id, lessons: 5, skill: ref }],
        ownerId: null,
      }),
    ).resolves.toMatchObject([
      { afterChapterId: chapter.id, chapters: [{ title: chapter.title }], lessons: 5 },
    ]);
  });

  it("continues after every chapter that teaches the skill, one that needs a tool included", async () => {
    const { chapter, course, skill } = await courseSetup();
    const ref = { description: skill.description, id: skill.id, key: skill.id, name: skill.name };

    const toolChapter = await addChapter({
      courseId: course.id,
      lessons: 4,
      position: 1,
      skillId: skill.id,
      title: "Entrevistas gravadas no editor de vídeo",
      tools: [{ essential: true, name: "Editor de vídeo" }],
    });

    await expect(
      planSkillExtensions({
        courseId: course.id,
        extensions: [{ lessons: 5, skill: ref }],
        ownerId: null,
      }),
    ).resolves.toMatchObject([
      {
        afterChapterId: toolChapter.id,
        chapters: [{ title: chapter.title }, { title: "Entrevistas gravadas no editor de vídeo" }],
        lessons: 5,
      },
    ]);
  });

  it("swaps the next chapter's lessons in for part of the stand-in when the goal re-plans", async () => {
    const { course, goal, plan, skill } = await setup({ dailyMinutes: 20 });
    const before = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    await addChapter({
      courseId: course.id,
      lessons: 4,
      position: 1,
      skillId: skill.id,
      title: "Entrevistas com perguntas situacionais",
    });

    await expect(replanGoalsWaitingOnSkills({ skillIds: [skill.id] })).resolves.toStrictEqual({
      failedGoalIds: [],
      goalIds: [goal.id],
    });

    const [items, after] = await Promise.all([
      planItems(plan.id),
      prisma.plan.findUniqueOrThrow({ where: { id: plan.id } }),
    ]);

    const lessons = items.filter((item) => item.kind === "lesson");

    expect(lessons.filter((item) => item.lessonId)).toHaveLength(OUTLINED_LESSONS + 4);

    expect(lessons.filter((item) => !item.lessonId).map((item) => item.skillId)).toStrictEqual([
      skill.id,
    ]);

    expect(after.estimateHours).toBeCloseTo(before.estimateHours ?? 0);
  });

  it("puts the next chapter in the stand-in's place this week, before the rest of the skill", async () => {
    const { course, goal, plan, skill } = await setup();

    await addChapter({
      courseId: course.id,
      lessons: 4,
      position: 1,
      skillId: skill.id,
      title: "Entrevistas com perguntas situacionais",
    });

    await expect(replanGoalsWaitingOnSkills({ skillIds: [skill.id] })).resolves.toStrictEqual({
      failedGoalIds: [],
      goalIds: [goal.id],
    });

    const items = await planItems(plan.id);
    const next = items.filter((item) => item.titleSnapshot.startsWith("Entrevistas"));

    expect(items.map((item) => item.titleSnapshot)).toStrictEqual([
      ...[1, 2, 3, 4, 5].map((index) => `Candidaturas e entrevistas ${index}`),
      ...[1, 2, 3, 4].map((index) => `Entrevistas com perguntas situacionais ${index}`),
      skill.name,
      "Trabalho",
    ]);

    expect(next.every((item) => item.scheduledFor && item.scheduledFor < NEXT_WEEK)).toBe(true);
  });
});
