import { randomUUID } from "node:crypto";
import { type Locator, type Page, expect } from "@playwright/test";
import { PROFILE_QUESTIONS } from "@zoonk/core/profile/questions/profile-question-rules";
import { db, eq, tables } from "@zoonk/db";
import { type goalUnderstandingFixture } from "@zoonk/testing/fixtures/goal-understandings";
import {
  goalFixture,
  planFixture,
  planItemFixture,
  plannedSkills,
} from "@zoonk/testing/fixtures/goals";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import {
  choiceItemContent,
  itemFixture,
  skillFixture,
  skillPrerequisiteFixture,
} from "@zoonk/testing/fixtures/skills";
import { FE_STRUCTURE, examBlueprintFixture } from "@zoonk/testing/fixtures/sources";

const ROUNDS = [
  ["Adding like terms", "Solving one-step equations", "Using parentheses"],
  ["Solving two-step equations", "Checking solutions"],
];

export const BEFORE_ABOUT_YOU = ["level", "buddy"];

/** The questions about the learner count as skipped, so these goals open past them. */
export const ANSWERED = ["targetDate", "level", "buddy", ...PROFILE_QUESTIONS];

export const QUANTUM: Parameters<typeof goalUnderstandingFixture>[0]["result"] = {
  goals: [
    {
      countryDependent: false,
      kind: "learn",
      subject: "quantum physics",
      subjectIsDiscipline: true,
      title: "Understand quantum physics",
    },
  ],
  route: "goals",
};

export async function sendGoal(page: Page, goal: string) {
  await page.goto("/start");
  await page.getByRole("textbox", { name: "I want to" }).fill(goal);
  await page.getByRole("button", { exact: true, name: "Continue" }).click();
}

export function testQuestion(page: Page, number: number, total?: number): Locator {
  return page
    .getByRole("progressbar", {
      name: new RegExp(`^Question ${number} of up to ${total ?? String.raw`\d+`}$`, "u"),
    })
    .filter({ visible: true });
}

/** The locator matches only this question's place, so it's hidden once the test moves on. */
export async function questionOnScreen(page: Page): Promise<Locator> {
  const bar = page.getByRole("progressbar", { name: /^Question \d+ of up to \d+$/u });
  const label = await bar.filter({ visible: true }).getAttribute("aria-label");

  if (!label) {
    throw new Error("Expected a question's segments on screen");
  }

  return page.getByRole("progressbar", { exact: true, name: label });
}

/**
 * Onboarding's last screen. These plans' topics have no lessons written for them, so it can still be
 * choosing the first ones.
 */
export function planReveal(page: Page): Locator {
  return page.getByRole("heading", {
    level: 1,
    name: /^(?:Your plan is ready|Choosing your first lessons)$/u,
  });
}

export function testLeave(page: Page): Locator {
  return page.getByRole("link", { exact: true, name: "Leave" }).filter({ visible: true });
}

export async function answerDontKnow(page: Page) {
  const asked = await questionOnScreen(page);
  await page.getByRole("button", { name: "I don’t know yet" }).click();
  await expect(asked).toBeHidden();
}

export async function stopTest(page: Page) {
  await testLeave(page).click();
  await page.getByRole("button", { name: "Stop and use my answers" }).click();
}

/**
 * The app typesets money and numbers for the page's language ("R$ 100" is drawn "R$100" in
 * English), so a seeded text is matched by its letters and digits, whatever sits between them.
 */
function asDrawn(text: string): RegExp {
  const gap = String.raw`[^\p{L}\p{N}]*`;
  const words = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return new RegExp(`^${gap}${words.join(gap)}${gap}$`, "u");
}

export async function sortSteps(page: Page, steps: readonly string[]) {
  const list = page.getByRole("list", { name: "Steps, in your order" });
  const rows = list.getByRole("button");
  await expect(rows).toHaveCount(steps.length);
  await expect(rows.first()).toBeEnabled();
  // The rows draw before their drag code arrives; a drag before then moves nothing.
  await expect(rows.first()).toHaveAttribute("aria-roledescription", "sortable");

  /* oxlint-disable no-await-in-loop -- Each drag starts from the order the last one left. */
  for (const [target, step] of steps.entries()) {
    const destination = rows.nth(target);

    const drawn = asDrawn(step);
    const text = await destination.textContent();

    if (!drawn.test(text ?? "")) {
      await list.getByRole("button", { name: drawn }).dragTo(destination, { steps: 12 });
      await expect(destination).toHaveText(drawn);
    }
  }
  /* oxlint-enable no-await-in-loop */
}

export const ORDER_STEPS = [
  "Write the equation",
  "Undo the addition",
  "Simplify both sides",
  "Check the answer",
];

/** A test asks questions a guess rarely gets right, two a topic: each topic gets three to order. */
export async function addOrderQuestions(goalId: string) {
  const items = await db.query.planItems.findMany({
    columns: { skillId: true },
    where: { plan: { goalId }, skillId: { isNotNull: true } },
  });

  await Promise.all(
    [...new Set(items.flatMap((item) => item.skillId ?? []))].flatMap((skillId) =>
      ["first", "second", "third"].map((copy) =>
        itemFixture({
          content: {
            question: `Put the ${copy} steps in order.`,
            reason: "In order.",
            steps: ORDER_STEPS,
          },
          format: "order",
          skillId,
        }),
      ),
    ),
  );
}

export function solvePlacementEquation(question: string): string | null {
  const equation = /x \+ (?<addend>\d+) = (?<total>\d+)/u.exec(question)?.groups;
  return equation ? String(Number(equation.total) - Number(equation.addend)) : null;
}

export async function createMappedGoal(userId: string, { exam = false, written = false } = {}) {
  const blueprint = exam ? await examBlueprintFixture() : null;

  const goal = await goalFixture({
    details: { answered: ANSWERED, subject: "algebra" },
    ...(blueprint && { examBlueprintId: blueprint.id, kind: "exam" }),
    planRevealedAt: null,
    prompt: "learn algebra",
    title: "Learn algebra",
    userId,
  });

  await mapGoalSkills({ goalId: goal.id, written });
  return goal;
}

/** As research does when the goal's exam makes each candidate choose which one they sit. */
export async function findExamWithChoice(goalId: string) {
  const blueprint = await examBlueprintFixture({ name: "FE", structure: FE_STRUCTURE });

  await db
    .update(tables.goals)
    .set({ examBlueprintId: blueprint.id })
    .where(eq(tables.goals.id, goalId));
}

export async function createGoalAtAboutYou(userId: string, answered: string[] = BEFORE_ABOUT_YOU) {
  const goal = await goalFixture({
    details: { answered, level: "none" },
    planRevealedAt: null,
    prompt: `learn algebra ${randomUUID()}`,
    title: "Learn algebra",
    userId,
  });

  await mapGoalSkills({ goalId: goal.id });
  return goal;
}

export async function writeSkillLesson({ skillId, title }: { skillId: string; title: string }) {
  const { lesson } = await playableLessonFixture({ lesson: { title }, steps: ["check"] });
  await lessonSkillFixture({ lessonId: lesson.id, skillId });
  return lesson.id;
}

/**
 * Replaces the empty plan a goal the app started has, as its build would. What follows a finished
 * test needs `written` lessons: without them the test asks for some, and whether that ask is over
 * decides between the plan's wait and its reveal.
 */
export async function mapGoalSkills({
  goalId,
  written = false,
}: {
  goalId: string;
  written?: boolean;
}) {
  await db.delete(tables.plans).where(eq(tables.plans.goalId, goalId));

  const suffix = randomUUID();

  const skills = await Promise.all(
    ROUNDS.flatMap((round) => round.map((name) => skillFixture({ name: `${name} ${suffix}` }))),
  );

  const roundOf = ROUNDS.flatMap((round, index) => round.map(() => index));

  const plan = await planFixture({
    goalId,
    graph: {
      skills: plannedSkills(skills.map((skill, index) => ({ ...skill, round: roundOf[index] }))),
    },
  });

  await Promise.all([
    ...skills
      .slice(1)
      .map((skill, index) =>
        skillPrerequisiteFixture({ prerequisiteId: skills[index]?.id ?? "", skillId: skill.id }),
      ),
    ...skills.map(async (skill, position) => {
      const title = `Lesson ${position + 1}`;

      return planItemFixture({
        kind: "lesson",
        lessonId: written ? await writeSkillLesson({ skillId: skill.id, title }) : null,
        planId: plan.id,
        position,
        skillId: skill.id,
        stageId: (roundOf[position] ?? 0) + 1,
        titleSnapshot: title,
      });
    }),
    ...skills.flatMap((skill, index) =>
      [1, 2].map((copy) =>
        itemFixture({
          content: {
            ...choiceItemContent(`Solve x + ${copy} = ${index + copy + 1}. What is x?`),
            options: [
              {
                isCorrect: true,
                misconception: null,
                reason: `Subtract ${copy} from both sides to get ${index + 1}.`,
                text: String(index + 1),
              },
              {
                isCorrect: false,
                misconception: "Adds instead of subtracting",
                reason: `Subtract ${copy} from both sides rather than adding it.`,
                text: String(index + copy * 2 + 1),
              },
              {
                isCorrect: false,
                misconception: "Uses the total as the value of x",
                reason: `The total includes the ${copy} added to x.`,
                text: String(index + copy + 1),
              },
            ],
          },
          skillId: skill.id,
        }),
      ),
    ),
  ]);
}

/**
 * A read goal's start: a first goal picks its buddy (kept as Zu), then its overview; a later goal
 * opens on the overview. Resolves on the overview, its main action in view.
 */
export async function reachGoalOverview(page: Page): Promise<void> {
  const buddy = page.getByRole("heading", { name: "Choose your buddy" });
  const personalize = page.getByRole("button", { exact: true, name: "Personalize" });

  await expect(buddy.or(personalize)).toBeVisible();

  if (await buddy.isVisible()) {
    await page.getByRole("button", { exact: true, name: "Continue" }).click();
  }

  await expect(personalize).toBeVisible();
}

/** Makes the read goal and opens its questions, as Personalize does. */
export async function personalizeGoal(page: Page): Promise<void> {
  await reachGoalOverview(page);
  await page.getByRole("button", { exact: true, name: "Personalize" }).click();
}

/**
 * About you's intro, before its first question: the learner answers now. By key, since a click
 * where the last screen's Continue was would be that click's second, which the bar drops.
 */
async function answerAboutYouNow(page: Page): Promise<void> {
  await page.getByRole("button", { exact: true, name: "Answer now" }).press("Enter");
}

/** A profile question, past a buddy still to pick and About you's intro when they come first. */
export async function reachProfileQuestion(page: Page, title: string): Promise<void> {
  const buddy = page.getByRole("heading", { name: "Choose your buddy" });
  const intro = page.getByRole("heading", { name: "About you" });
  const question = page.getByRole("heading", { name: title });

  await expect(buddy.or(intro).or(question)).toBeVisible();

  if (await buddy.isVisible()) {
    await page.getByRole("button", { exact: true, name: "Continue" }).click();
    await expect(intro.or(question)).toBeVisible();
  }

  if (await intro.isVisible()) {
    await answerAboutYouNow(page);
  }

  await expect(question).toBeVisible();
}
