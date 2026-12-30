import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { beforeEach, describe, expect, it } from "vitest";
import { addEnglishChapter } from "../../library/curriculum/_test-utils/english-chapter";
import { loadMilestoneCounts } from "../../milestones/award-milestones";
import { languagePlanFixture } from "../_test-utils/language-plan";
import { loadPlanChangeView } from "../_utils/owned-plan";
import { addBackToPlan } from "../add-back-to-plan";
import { type PlanOperation } from "../plan-contract";
import { refreshGoalPath } from "../refresh-goal-path";
import { decidePathChange } from "./decide-path-change";
import { proposePathChange } from "./edit-path";

const CHAPTERS = ["Meet someone", "Say your address", "Order a drink", "Tell a story"] as const;

type Title = (typeof CHAPTERS)[number];
type Move = Extract<PlanOperation, { kind: "moveChapters" }>["moves"][number];

/**
 * Four chapters of three lessons: three from zero, each built on the one before, and a later one.
 */
async function setup() {
  const course = await courseFixture({ format: "language", language: "pt", targetLanguage: "en" });

  const skills = await Promise.all(
    CHAPTERS.map((name, index) =>
      skillFixture({
        language: "pt",
        level: index === 3 ? "intermediate" : "beginner",
        name: `${name} ${course.id}`,
        targetLanguage: "en",
      }),
    ),
  );

  for (const [position, title] of CHAPTERS.entries()) {
    // oxlint-disable-next-line no-await-in-loop -- Chapters keep their course order.
    const chapter = await addEnglishChapter({
      courseId: course.id,
      lessons: 3,
      position,
      skillIds: [skills[position]?.id ?? ""],
      title,
    });

    if (title === "Tell a story") {
      // oxlint-disable-next-line no-await-in-loop -- Follows its chapter.
      await db
        .update(tables.courseChapters)
        .set({ level: "intermediate" })
        .where(eq(tables.courseChapters.chapterId, chapter.id));
    }
  }

  await db
    .insert(tables.skillPrerequisites)
    .values(
      [1, 2].map((index) => ({
        prerequisiteId: skills[index - 1]?.id ?? "",
        skillId: skills[index]?.id ?? "",
      })),
    );

  const { goal, plan } = await languagePlanFixture({
    aim: "B1",
    courseId: course.id,
    situations: skills.map(({ id, name }, index) => ({
      id,
      lessons: 3,
      name,
      round: index === 3 ? 1 : 0,
    })),
  });

  const move = (title: Title, to: Move["to"]): Move => ({
    skillIds: [skills[CHAPTERS.indexOf(title)]?.id ?? ""],
    title,
    to,
  });

  return { goalId: goal.id, move, planId: plan.id, userId: goal.userId };
}

/** The chapters of the lessons still to do, one entry a visit. */
async function readAhead(planId: string): Promise<string[]> {
  const items = await db.query.planItems.findMany({
    orderBy: { position: "asc" },
    where: { kind: "lesson", planId, status: "todo" },
    with: { chapter: { columns: { title: true } } },
  });

  return items
    .map((item) => item.chapter?.title ?? "")
    .filter((title, index, all) => title !== all[index - 1]);
}

async function finishLessons({ count, planId }: { count: number; planId: string }) {
  const items = await db.query.planItems.findMany({
    limit: count,
    orderBy: { position: "asc" },
    where: { kind: "lesson", planId, status: "todo" },
  });

  await db
    .update(tables.planItems)
    .set({ completedAt: new Date(), status: "done" })
    .where(matching.planItems({ id: { in: items.map((item) => item.id) } }));
}

function propose({ goalId, moves }: { goalId: string; moves: Move[] }) {
  return proposePathChange({
    goalId,
    operations: [{ kind: "moveChapters", moves }],
    reason: "",
    source: "planEdit",
  });
}

async function apply({ goalId, moves }: { goalId: string; moves: Move[] }) {
  const proposal = await propose({ goalId, moves });

  if (proposal.status !== "proposed") {
    throw new Error(`Expected a proposal, received ${proposal.status}`);
  }

  const { changeId } = proposal;
  const { effect, quote } = await loadPlanChangeView(changeId);

  await expect(
    decidePathChange({ changeId, decision: { quote, status: "applied" }, goalId }),
  ).resolves.toMatchObject({ change: { status: "applied" }, status: "updated" });

  return { changeId, effect };
}

describe("the learner's own order of chapters", () => {
  let plan: Awaited<ReturnType<typeof setup>>;

  beforeEach(async () => {
    plan = await setup();
    await finishLessons({ count: 1, planId: plan.planId });
    await refreshGoalPath({ goalId: plan.goalId });
  });

  it("teaches the chapter they ask for next, through replans, until they undo it", async () => {
    const { goalId, move, planId } = plan;

    const { changeId, effect } = await apply({ goalId, moves: [move("Order a drink", "next")] });

    expect(effect).toMatchObject({
      chapters: { next: ["Order a drink"], out: [], waiting: ["Meet someone"] },
      lessonsAdded: 0,
      lessonsRemoved: 0,
    });

    const asked = ["Order a drink", "Meet someone", "Say your address", "Tell a story"];

    await expect(readAhead(planId)).resolves.toStrictEqual(asked);

    await expect(
      decidePathChange({ changeId, decision: { status: "undone" }, goalId }),
    ).resolves.toMatchObject({ status: "updated" });

    await expect(readAhead(planId)).resolves.toStrictEqual([...CHAPTERS]);

    await apply({ goalId, moves: [move("Order a drink", "next")] });
    await finishLessons({ count: 1, planId });
    await refreshGoalPath({ goalId });

    await expect(readAhead(planId)).resolves.toStrictEqual(asked);
  });

  it("keeps the learner in the stage they're in, which moving its other chapters never beats", async () => {
    const { goalId, move, planId, userId } = plan;

    await apply({ goalId, moves: [move("Order a drink", "next")] });
    await refreshGoalPath({ goalId });

    const items = await db.query.planItems.findMany({
      orderBy: { position: "asc" },
      where: { kind: "lesson", planId },
      with: { chapter: { columns: { title: true } } },
    });

    const stages = [...Map.groupBy(items, (item) => item.stageId).values()];

    // The first stage keeps its two lessons: the one studied, and the first of the chapter asked for.
    expect(
      stages.map((own) => own.map((item) => `${item.chapter?.title} (${item.status})`)),
    ).toStrictEqual([
      ["Meet someone (done)", "Order a drink (todo)"],
      ["Order a drink (todo)", "Order a drink (todo)"],
      ["Meet someone (todo)", "Meet someone (todo)"],
      Array.from({ length: 3 }, () => "Say your address (todo)"),
      Array.from({ length: 3 }, () => "Tell a story (todo)"),
    ]);

    await expect(loadMilestoneCounts(userId)).resolves.toMatchObject({ stages: 0 });
  });

  it("puts a chapter off to the end of its level, never past it", async () => {
    const { goalId, move, planId } = plan;

    const { effect } = await apply({ goalId, moves: [move("Meet someone", "later")] });

    expect(effect?.chapters).toStrictEqual({
      next: ["Say your address"],
      out: [],
      waiting: ["Meet someone"],
    });

    await refreshGoalPath({ goalId });

    await expect(readAhead(planId)).resolves.toStrictEqual([
      "Say your address",
      "Order a drink",
      "Meet someone",
      "Tell a story",
    ]);
  });

  it("leaves a chapter out, through replans, until the learner adds it back", async () => {
    const { goalId, move, planId } = plan;

    const { effect } = await apply({ goalId, moves: [move("Say your address", "out")] });

    expect(effect).toMatchObject({
      chapters: { next: [], out: ["Say your address"], waiting: [] },
      lessonsRemoved: 3,
    });

    await refreshGoalPath({ goalId });

    await expect(readAhead(planId)).resolves.toStrictEqual([
      "Meet someone",
      "Order a drink",
      "Tell a story",
    ]);

    const left = foundRow(
      await db.query.planItems.findFirst({ where: { planId, status: "skipped" } }),
    );

    await addBackToPlan({ goalId, key: `chapter:${left.chapterId}` });
    await refreshGoalPath({ goalId });

    await expect(readAhead(planId)).resolves.toStrictEqual([...CHAPTERS]);
  });

  it("offers nothing when the path would stay as it is", async () => {
    const { goalId, move } = plan;

    await expect(
      Promise.all([
        propose({ goalId, moves: [move("Meet someone", "next")] }),
        propose({ goalId, moves: [move("Tell a story", "later")] }),
      ]),
    ).resolves.toStrictEqual([{ status: "unchanged" }, { status: "unchanged" }]);
  });
});
