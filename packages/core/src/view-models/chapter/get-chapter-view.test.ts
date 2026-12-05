import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learnerSkillFixture, mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { signedInCourseGoal } from "../_test-utils/course-goal";
import { getChapterView } from "./get-chapter-view";

function studied({ skillId, userId }: { skillId: string; userId: string }) {
  return learnerSkillFixture({
    lastReviewedAt: new Date(),
    reps: 1,
    skillId,
    stability: 3,
    state: "learning",
    userId,
  });
}

function noticeSubject(name: string, topic: string) {
  return {
    citation: { passage: "Conteúdo programático", sourceId: "notice" },
    name,
    questions: 10,
    topics: [topic],
    weight: null,
  };
}

function graphSkill(skill: { id: string; name: string }, area: string) {
  return { area, lessons: 1, name: skill.name, phase: 0, skillId: skill.id };
}

describe(getChapterView, () => {
  it("finds only chapters of the learner's own plan", async () => {
    const { chapters, goal } = await signedInCourseGoal();
    const chapterId = chapters[0]?.id ?? "";

    mockSession(null);

    await expect(getChapterView({ chapterId })).resolves.toStrictEqual({ status: "unauthorized" });

    const other = await userFixture();
    mockSession(other.id);

    await expect(getChapterView({ chapterId, goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    mockSession(goal.userId);
    const outside = await libraryChapterFixture();

    await expect(getChapterView({ chapterId: outside.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(getChapterView({ chapterId: "not-a-chapter" })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("lists the chapter's lessons with the next one to open, its map and its number", async () => {
    const { chapters, lessons, skills, user } = await signedInCourseGoal({
      statuses: ["done", "done", "done", "todo"],
    });

    await Promise.all([
      studied({ skillId: skills[2]?.id ?? "", userId: user.id }),
      prisma.lesson.update({ data: { contentStatus: "completed" }, where: { id: lessons[2]?.id } }),
    ]);

    const result = await getChapterView({ chapterId: chapters[1]?.id ?? "" });
    const view = result.status === "ready" ? result.chapter : null;

    expect(view?.chapter).toStrictEqual({
      chapterId: chapters[1]?.id,
      level: "overview",
      position: 2,
      state: "current",
      subject: null,
      title: "Inside the atom",
    });

    expect(
      view?.lessons.map((lesson) => [
        lesson.lessonId,
        lesson.state,
        lesson.minutes,
        lesson.written,
      ]),
    ).toStrictEqual([
      [lessons[2]?.id, "done", 7, true],
      [lessons[3]?.id, "next", 8, false],
    ]);

    expect(
      view?.skills.map((skill) => [skill.name, skill.state, skill.prerequisiteIds]),
    ).toStrictEqual([
      ["Orbital", "learning", [skills[1]?.id]],
      ["Energy levels", "new", [skills[2]?.id]],
    ]);

    expect(view?.lessons[1]?.skillIds).toStrictEqual([skills[3]?.id]);
    expect(view?.counts).toMatchObject({ learning: 1, new: 1, total: 2 });
  });

  it("marks the first lesson next in an unstarted upcoming chapter", async () => {
    const { chapters, lessons } = await signedInCourseGoal();

    const result = await getChapterView({ chapterId: chapters[1]?.id ?? "" });
    const view = result.status === "ready" ? result.chapter : null;

    expect(view?.chapter.state).toBe("upcoming");

    expect(view?.lessons.map((lesson) => [lesson.lessonId, lesson.state])).toStrictEqual([
      [lessons[2]?.id, "next"],
      [lessons[3]?.id, "upcoming"],
    ]);
  });

  it("lists a lesson an undated plan set aside as not planned, never next, and the chapter not done", async () => {
    const { chapters, lessons } = await signedInCourseGoal({
      statuses: ["done", "skipped", "todo", "todo"],
    });

    const result = await getChapterView({ chapterId: chapters[0]?.id ?? "" });
    const view = result.status === "ready" ? result.chapter : null;

    expect(view?.chapter.state).toBe("upcoming");

    expect(
      view?.lessons.map((lesson) => [lesson.lessonId, lesson.plan, lesson.state]),
    ).toStrictEqual([
      [lessons[0]?.id, "planned", "done"],
      [lessons[1]?.id, "notPlanned", "upcoming"],
    ]);
  });

  it("keeps a lesson a dated plan set aside in the plan, without a day or Continue", async () => {
    const { chapters, goal, lessons } = await signedInCourseGoal({
      statuses: ["done", "skipped", "todo", "todo"],
    });

    await prisma.goal.update({
      data: { targetDate: new Date("2099-01-01") },
      where: { id: goal.id },
    });

    const result = await getChapterView({ chapterId: chapters[0]?.id ?? "" });
    const view = result.status === "ready" ? result.chapter : null;

    expect(
      view?.lessons.map((lesson) => [lesson.lessonId, lesson.plan, lesson.state]),
    ).toStrictEqual([
      [lessons[0]?.id, "planned", "done"],
      [lessons[1]?.id, "setAside", "upcoming"],
    ]);
  });

  it("lists the chapter's lessons the plan leaves out, done once the learner finished one", async () => {
    const { chapters, lessons, user } = await signedInCourseGoal();
    const chapterId = chapters[0]?.id ?? "";

    const [left, finished] = await Promise.all([
      libraryLessonFixture({ title: "Spin" }),
      libraryLessonFixture({ title: "Tunneling" }),
    ]);

    await Promise.all([
      chapterLessonFixture({ chapterId, lessonId: left.id, position: 2 }),
      chapterLessonFixture({ chapterId, lessonId: finished.id, position: 3 }),
      learningEventFixture({ contentIds: { lessonId: finished.id }, userId: user.id }),
    ]);

    const result = await getChapterView({ chapterId });
    const view = result.status === "ready" ? result.chapter : null;

    expect(
      view?.lessons.map((lesson) => [lesson.lessonId, lesson.plan, lesson.state]),
    ).toStrictEqual([
      [lessons[0]?.id, "planned", "next"],
      [lessons[1]?.id, "planned", "upcoming"],
      [left.id, "notPlanned", "upcoming"],
      [finished.id, "notPlanned", "done"],
    ]);
  });

  it("numbers a course plan's chapter as the course lists it, whatever order the plan teaches", async () => {
    const { chapters, items } = await signedInCourseGoal();

    await Promise.all(
      items.map((item, index) =>
        prisma.planItem.update({ data: { position: 100 + index }, where: { id: item.id } }),
      ),
    );

    await Promise.all(
      items.map((item, index) =>
        prisma.planItem.update({ data: { position: (index + 2) % 4 }, where: { id: item.id } }),
      ),
    );

    const [first, second] = await Promise.all(
      chapters.map((chapter) => getChapterView({ chapterId: chapter.id })),
    );

    expect(first?.status === "ready" ? first.chapter.chapter.position : null).toBe(1);
    expect(second?.status === "ready" ? second.chapter.chapter.position : null).toBe(2);
  });

  it("points each chapter at the one the plan teaches after it, and the last at none", async () => {
    const { chapters } = await signedInCourseGoal();

    const views = await Promise.all(
      chapters.map((chapter) => getChapterView({ chapterId: chapter.id })),
    );

    expect(
      views.map((view) => (view.status === "ready" ? view.chapter.nextChapterId : "missing")),
    ).toStrictEqual([...chapters.slice(1).map((chapter) => chapter.id), null]);
  });

  it("marks next the lesson today's session opens next, then the plan's next one", async () => {
    const { chapters, goal, items, lessons, user } = await signedInCourseGoal();
    const chapterId = chapters[0]?.id ?? "";

    const nextOf = async () => {
      const result = await getChapterView({ chapterId });
      const view = result.status === "ready" ? result.chapter : null;
      return view?.lessons.find((lesson) => lesson.state === "next")?.lessonId;
    };

    await prisma.planItem.update({ data: { position: 10 }, where: { id: items[0]?.id } });
    await prisma.planItem.update({ data: { position: 0 }, where: { id: items[1]?.id } });

    await expect(nextOf()).resolves.toBe(lessons[1]?.id);

    const session = await studySessionFixture({
      goalId: goal.id,
      localDate: getDateInTimeZone({ date: new Date(), timeZone: getAnswerTimeZone({ goal }) }),
      userId: user.id,
    });

    await Promise.all([
      studySessionBlockFixture({
        lessonId: lessons[1]?.id,
        position: 0,
        sessionId: session.id,
        status: "pending",
      }),
      studySessionBlockFixture({
        lessonId: lessons[0]?.id,
        position: 1,
        sessionId: session.id,
        status: "active",
      }),
    ]);

    await expect(nextOf()).resolves.toBe(lessons[0]?.id);
  });

  it("numbers a chapter in its subject, as the subject's page lists it", async () => {
    const user = await userFixture();

    const [blueprint, spelling, law, cohesion] = await Promise.all([
      examBlueprintFixture({
        structure: {
          formats: [],
          mock: null,
          rules: [],
          subjects: [
            noticeSubject("Língua Portuguesa", "Ortografia"),
            noticeSubject("Direito Constitucional", "Princípios"),
          ],
        },
      }),
      skillFixture({ name: "Aplicar a ortografia" }),
      skillFixture({ name: "Aplicar os princípios" }),
      skillFixture({ name: "Analisar a coesão" }),
    ]);

    const [goal, spellingChapter, lawChapter, cohesionChapter] = await Promise.all([
      goalFixture({ examBlueprintId: blueprint.id, kind: "exam", userId: user.id }),
      libraryChapterFixture({ title: "Grafia" }),
      libraryChapterFixture({ title: "A Constituição" }),
      libraryChapterFixture({ title: "Coesão" }),
    ]);

    const plan = await planFixture({
      goalId: goal.id,
      graph: {
        phases: [{ name: "Fundamentos" }],
        skills: [
          graphSkill(spelling, "Língua Portuguesa"),
          graphSkill(law, "Direito Constitucional"),
          graphSkill(cohesion, "Língua Portuguesa"),
        ],
      },
    });

    const items = [
      { chapter: spellingChapter, day: "2026-10-06", skill: spelling },
      { chapter: lawChapter, day: "2026-10-07", skill: law },
      { chapter: cohesionChapter, day: "2026-10-08", skill: cohesion },
    ];

    await Promise.all(
      items.map((item, position) =>
        planItemFixture({
          chapterId: item.chapter.id,
          planId: plan.id,
          position,
          scheduledFor: new Date(`${item.day}T00:00:00.000Z`),
          skillId: item.skill.id,
        }),
      ),
    );

    await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });
    mockSession(user.id);

    const result = await getChapterView({ chapterId: cohesionChapter.id });
    const view = result.status === "ready" ? result.chapter : null;

    expect(view?.chapter).toMatchObject({
      position: 2,
      subject: { key: "lingua-portuguesa", name: "Língua Portuguesa" },
      title: "Coesão",
    });
  });

  it("opens a chapter whose skills were all met in an earlier chapter", async () => {
    const { plan, skills } = await signedInCourseGoal({
      statuses: ["done", "done", "todo", "todo"],
    });

    const atom = skills[0];

    const [chapter, lesson] = await Promise.all([
      libraryChapterFixture({ level: "overview", title: "Atoms again" }),
      libraryLessonFixture({ estimatedMinutes: 4, title: "Atoms in a solid" }),
    ]);

    await Promise.all([
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: atom?.id ?? "" }),
      planItemFixture({
        chapterId: chapter.id,
        lessonId: lesson.id,
        phase: 1,
        planId: plan.id,
        position: 4,
        titleSnapshot: lesson.title,
      }),
    ]);

    const result = await getChapterView({ chapterId: chapter.id });
    const view = result.status === "ready" ? result.chapter : null;

    expect(view?.chapter).toMatchObject({ position: 3, state: "upcoming", title: "Atoms again" });

    expect(view?.lessons.map((item) => [item.lessonId, item.state])).toStrictEqual([
      [lesson.id, "next"],
    ]);

    expect(view?.skills.map((skill) => skill.name)).toStrictEqual(["Atom"]);
  });

  it("counts a chapter item's lessons done once their skills are studied", async () => {
    const { chapters, items, lessons, plan, skills, user } = await signedInCourseGoal();

    await prisma.planItem.deleteMany({ where: { id: { in: items.map((item) => item.id) } } });

    await planItemFixture({
      chapterId: chapters[0]?.id ?? null,
      kind: "chapter",
      phase: 0,
      planId: plan.id,
      position: 0,
    });

    await studied({ skillId: skills[0]?.id ?? "", userId: user.id });

    const result = await getChapterView({ chapterId: chapters[0]?.id ?? "" });
    const view = result.status === "ready" ? result.chapter : null;

    expect(view?.lessons.map((lesson) => [lesson.lessonId, lesson.state])).toStrictEqual([
      [lessons[0]?.id, "done"],
      [lessons[1]?.id, "next"],
    ]);
  });

  it("counts open mistakes on its skills and keeps finished lessons' summary cards", async () => {
    const { chapters, lessons, skills, user } = await signedInCourseGoal({
      statuses: ["done", "todo", "todo", "todo"],
    });

    await Promise.all([
      prisma.lesson.update({
        data: { summary: { ideas: [{ text: "Atoms are mostly empty." }] } },
        where: { id: lessons[0]?.id },
      }),
      prisma.lesson.update({
        data: { summary: { ideas: [{ text: "Not finished yet." }] } },
        where: { id: lessons[1]?.id },
      }),
      mistakeFixture({ skillId: skills[0]?.id, userId: user.id }),
      mistakeFixture({ skillId: skills[1]?.id, userId: user.id }),
      mistakeFixture({ skillId: skills[1]?.id, status: "fixed", userId: user.id }),
      mistakeFixture({ skillId: skills[2]?.id, userId: user.id }),
    ]);

    const result = await getChapterView({ chapterId: chapters[0]?.id ?? "" });
    const view = result.status === "ready" ? result.chapter : null;

    expect(view?.mistakes).toStrictEqual({ open: 2 });

    expect(view?.summaries).toStrictEqual([
      { ideas: ["Atoms are mostly empty."], lessonId: lessons[0]?.id, title: "Lesson about Atom" },
    ]);
  });

  it("counts no mistakes from a subject the learner took out of the plan", async () => {
    const { chapters, plan, skills, user } = await signedInCourseGoal({
      statuses: ["done", "done", "todo", "todo"],
    });

    await Promise.all([
      prisma.plan.update({
        data: {
          graph: {
            phases: [{ name: "Removed" }, { name: "Kept" }],
            skills: skills.map((skill, index) => ({
              lessons: 1,
              name: skill.name,
              phase: Math.floor(index / 2),
              skillId: skill.id,
            })),
          },
          settings: { skippedAreas: ["Removed"] },
        },
        where: { id: plan.id },
      }),
      mistakeFixture({ skillId: skills[0]?.id, userId: user.id }),
      mistakeFixture({ skillId: skills[2]?.id, userId: user.id }),
    ]);

    const [removed, kept] = await Promise.all(
      chapters.map((chapter) => getChapterView({ chapterId: chapter.id })),
    );

    expect(removed?.status === "ready" && removed.chapter.mistakes).toStrictEqual({ open: 0 });
    expect(kept?.status === "ready" && kept.chapter.mistakes).toStrictEqual({ open: 1 });
  });
});
