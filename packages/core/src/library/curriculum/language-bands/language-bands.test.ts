import { randomUUID } from "node:crypto";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { languageSkillGraphFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../../_test-utils/mock-session";
import { languagePlanFixture } from "../../../plans/_test-utils/language-plan";
import { loadPlanAtToken } from "../../../plans/_utils/plan-token";
import { applyPathEdit } from "../../../plans/path/edit-path";
import { type PlanSettings, parsePlanGraph } from "../../../plans/path/plan-state";
import { refreshGoalPath } from "../../../plans/refresh-goal-path";
import { readPlanLevel } from "../../../view-models/language/_utils/plan-level";
import { mockSearchTerms, uniqueWord } from "../../identity/_test-utils/identity-mocks";
import { addEnglishChapter } from "../_test-utils/english-chapter";
import { type OutlineChapter, saveOutlineChapter } from "../save-outline-chapter";
import { loadBandRewrite } from "./band-inputs";
import { listOldLanguageBands, listPlansBehindCourse } from "./old-bands";
import { placeBand } from "./place-band";
import { relayPlan } from "./relay-plan";
import { saveBand } from "./save-band";

const OLD = ["Letters and sounds", "Greetings", "Definite articles", "Food words"] as const;
const NEW = ["Meet someone", "When you don't follow", "Order a drink"] as const;

/** Where what each old chapter taught is now: nowhere for the two about the language itself. */
const TAUGHT_BY = {
  "Definite articles": null,
  "Food words": 2,
  Greetings: 0,
  "Letters and sounds": null,
};

const { provenance } = taskResult({});

function newLesson(title: string, skills: string[]) {
  return {
    canDo: `Do ${title}`,
    description: `Why ${title} matters`,
    estimatedMinutes: 3,
    skills,
    title,
  };
}

function newChapter(title: string): OutlineChapter {
  return {
    description: `What ${title} covers`,
    lessons: [
      newLesson(`${title}: first`, [`${title} skill 1`]),
      newLesson(`${title}: second`, [`${title} skill 2`]),
      { ...newLesson(`${title}: all of it`, []), scene: true },
    ],
    objectives: ["Get by"],
    skillKeys: [],
    title,
    tools: [],
  };
}

async function oldCourse() {
  const { id: organizationId } = await aiOrganizationFixture();

  const course = await courseFixture({
    format: "language",
    isPublished: true,
    language: "pt",
    organizationId,
    targetLanguage: "en",
  });

  const skills = await Promise.all(
    OLD.map((name) =>
      skillFixture({
        language: "pt",
        level: "beginner",
        name: `${name} ${course.id}`,
        targetLanguage: "en",
      }),
    ),
  );

  const chapters = [];

  for (const [position, title] of OLD.entries()) {
    chapters.push(
      // oxlint-disable-next-line no-await-in-loop -- Chapters keep their course order.
      await addEnglishChapter({
        courseId: course.id,
        lessons: 2,
        position,
        skillIds: [skills[position]?.id ?? ""],
        title,
      }),
    );
  }

  /** Someone who studies the level, or only some of its chapters. */
  const learner = async ({
    settings,
    titles = OLD,
  }: { settings?: Partial<PlanSettings>; titles?: readonly (typeof OLD)[number][] } = {}) =>
    languagePlanFixture({
      courseId: course.id,
      settings,
      situations: skills
        .filter((_, index) => titles.some((title) => title === OLD[index]))
        .map(({ id, name }) => ({ id, lessons: 2, name })),
    });

  return { chapters, course, learner, skills };
}

async function readAhead(planId: string): Promise<string[]> {
  const items = await db.query.planItems.findMany({
    columns: { titleSnapshot: true },
    orderBy: { position: "asc" },
    where: { kind: "lesson", planId, status: "todo" },
  });

  return items.map((item) => item.titleSnapshot);
}

async function readStored(id: string): Promise<string[]> {
  const stored = foundRow(await db.query.languageSkillGraphs.findFirst({ where: { id } }));
  return parsePlanGraph(stored.graph).skills.map((skill) => skill.name);
}

async function finishLessons(planId: string, titles: readonly string[]) {
  const { rowCount } = await db
    .update(tables.planItems)
    .set({ completedAt: new Date(), status: "done" })
    .where(
      eq(
        tables.planItems.id,
        foundRow(
          await db.query.planItems.findFirst({ where: { planId, titleSnapshot: titles[0] ?? "" } }),
        ).id,
      ),
    );

  expect(rowCount).toBe(1);

  if (titles.length > 1) {
    await finishLessons(planId, titles.slice(1));
  }
}

function lessonsOf(title: (typeof NEW)[number]): string[] {
  return [`${title}: first`, `${title}: second`, `${title}: all of it`];
}

describe("outlining a language band again", () => {
  it("moves every learner to the new chapters with what they finished and chose", async () => {
    const { chapters, course, learner, skills } = await oldCourse();

    // They added a chapter's lessons from its page, then took them back.
    const newcomer = await learner({
      settings: {
        chapterLessons: [
          { chapterId: chapters[3]?.id ?? "", included: false, lessonIds: [randomUUID()] },
        ],
      },
    });

    const finisher = await learner();
    const graduate = await learner();
    const mover = await learner();
    const visitor = await learner({ titles: ["Food words"] });
    await finishLessons(finisher.plan.id, ["Letters and sounds 1", "Letters and sounds 2"]);
    await finishLessons(finisher.plan.id, ["Greetings 1", "Greetings 2"]);
    await finishLessons(mover.plan.id, ["Greetings 1"]);

    await finishLessons(
      graduate.plan.id,
      OLD.flatMap((title) => [`${title} 1`, `${title} 2`]),
    );

    const readLevel = () =>
      readPlanLevel({ goalId: graduate.goal.id, target: null, userId: graduate.user.id });

    const levelBefore = await readLevel();

    for (const [{ goal, user }, to] of [
      [finisher, "out"],
      [mover, "next"],
    ] as const) {
      mockSession(user.id);

      // oxlint-disable-next-line no-await-in-loop -- Each learner is signed in for their own change.
      const context = foundRow(await loadPlanAtToken(goal.id));

      // oxlint-disable-next-line no-await-in-loop -- As above.
      await applyPathEdit({
        context,
        operations: [
          {
            kind: "moveChapters",
            moves: [{ skillIds: [skills[3]?.id ?? ""], title: "Food words", to }],
          },
        ],
      });
    }

    await expect(readAhead(mover.plan.id)).resolves.toStrictEqual([
      "Food words 1",
      "Food words 2",
      "Letters and sounds 1",
      "Letters and sounds 2",
      "Greetings 2",
      "Definite articles 1",
      "Definite articles 2",
    ]);

    const store = async ({ plan }: typeof newcomer) =>
      languageSkillGraphFixture({
        graph: foundRow(await db.query.plans.findFirst({ where: { id: plan.id } })).graph as object,
        primaryCourseId: course.id,
        promptKey: randomUUID(),
      });

    const stored = await store(newcomer);
    const storedVisit = await store(visitor);

    const target = { courseId: course.id, level: "beginner" as const };

    const listed = async () =>
      (await listOldLanguageBands()).find((band) => band.courseId === course.id);

    await expect(listed()).resolves.toMatchObject({
      chapters: 4,
      forExam: false,
      learners: 5,
      level: "beginner",
    });

    const rewrite = foundRow(await loadBandRewrite(target));

    const placing = {
      ...target,
      chapters: await saveBand({
        chapters: NEW.map((title) => newChapter(title)),
        provenance,
        rewrite,
        workflowRunId: randomUUID(),
      }),
      matches: Object.fromEntries(
        chapters.map((chapter, index) => [chapter.id, TAUGHT_BY[OLD[index] ?? "Greetings"]]),
      ),
    };

    // Written, but not in the course yet: a run that stopped here changed nothing.
    await expect(listed()).resolves.toMatchObject({ chapters: 4 });

    await refreshGoalPath({ goalId: newcomer.goal.id });

    await expect(readAhead(newcomer.plan.id)).resolves.toHaveLength(8);

    await placeBand(placing);
    await placeBand(placing);

    const goalIds = [newcomer, finisher, mover, visitor].map(({ goal }) => goal.id);

    // Through the whole level, so none of it comes back, under chapters nothing old matched included.
    await expect(readAhead(graduate.plan.id)).resolves.toStrictEqual([]);
    expect(levelBefore).not.toBeNull();
    await expect(readLevel()).resolves.toStrictEqual(levelBefore);

    await expect(listed()).resolves.toBeUndefined();
    await expect(listPlansBehindCourse(course.id)).resolves.toStrictEqual(goalIds.toSorted());

    for (const goalId of goalIds) {
      // oxlint-disable-next-line no-await-in-loop -- One plan at a time, as a wave of one.
      await relayPlan(goalId);
    }

    await expect(listPlansBehindCourse(course.id)).resolves.toStrictEqual([]);

    await expect(readAhead(newcomer.plan.id)).resolves.toStrictEqual(
      NEW.flatMap((title) => lessonsOf(title)),
    );

    await expect(readAhead(visitor.plan.id)).resolves.toStrictEqual(lessonsOf("Order a drink"));

    // Past the greetings, so past the chapter that teaches them now, and still without the food.
    await expect(readAhead(finisher.plan.id)).resolves.toStrictEqual(
      lessonsOf("When you don't follow"),
    );

    await expect(readAhead(mover.plan.id)).resolves.toStrictEqual([
      ...lessonsOf("Order a drink"),
      ...lessonsOf("Meet someone"),
      ...lessonsOf("When you don't follow"),
    ]);

    await expect(
      db.query.planItems.findMany({
        columns: { titleSnapshot: true },
        orderBy: { titleSnapshot: "asc" },
        where: { planId: finisher.plan.id, status: "done" },
      }),
    ).resolves.toStrictEqual(
      ["Greetings 1", "Greetings 2", "Letters and sounds 1", "Letters and sounds 2"].map(
        (titleSnapshot) => ({ titleSnapshot }),
      ),
    );

    await expect(readStored(stored.id)).resolves.toStrictEqual([...NEW]);
    await expect(readStored(storedVisit.id)).resolves.toStrictEqual(["Order a drink"]);
  });

  it("never gives a later goal what it replaced, asked for by its very name", async () => {
    const { id: organizationId } = await aiOrganizationFixture();
    const pair = { language: "pt", targetLanguage: "en" };

    const course = await courseFixture({
      ...pair,
      format: "language",
      isPublished: true,
      organizationId,
      outlineStatus: "running",
    });

    const target = { courseId: course.id, level: "beginner" as const };
    const chapter = newChapter(`Spelling a street name ${uniqueWord()}`);
    const scope = { ...pair, generalGoal: null, ownerId: null, teamId: null };

    const ask = ({ lessons, position }: Pick<OutlineChapter, "lessons"> & { position: number }) =>
      saveOutlineChapter({
        ...target,
        chapter: { ...chapter, lessons },
        goalSkills: [],
        position,
        provenance,
        scope,
        workflowRunId: randomUUID(),
      });

    mockSearchTerms([]);

    // The nearest candidate is always taken, so what comes back is whatever was still on offer.
    vi.mocked(decideLibraryIdentity).mockImplementation(({ candidates: [first] }) =>
      Promise.resolve({
        match: first ? { id: first.id, model: "test", probability: 1 } : null,
        verdicts: [],
      }),
    );

    const old = await ask({ lessons: chapter.lessons.slice(0, 2), position: 0 });
    const rewrite = foundRow(await loadBandRewrite(target));

    await placeBand({
      ...target,
      chapters: await saveBand({
        chapters: [newChapter("Meet someone")],
        provenance,
        rewrite,
        workflowRunId: randomUUID(),
      }),
      matches: {},
    });

    const again = await ask({ lessons: chapter.lessons, position: 1 });

    expect(again.chapterId).not.toBe(old.chapterId);
    expect(again.lessonIds.filter((id) => old.lessonIds.includes(id))).toStrictEqual([]);

    const listed = await listOldLanguageBands();

    expect(listed.filter((band) => band.courseId === course.id)).toStrictEqual([]);
  });
});
