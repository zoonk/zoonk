import { parsePlanGraph } from "../../../packages/core/src/plans/planner/plan-state.ts";
import { prisma } from "../../../packages/db/src/index.ts";
import {
  choiceItemContent,
  itemFixture,
  skillFixture,
} from "../../../packages/testing/src/fixtures/skills.ts";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "../../../packages/testing/src/fixtures/study-sessions.ts";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { COURSE_MATCH_PROOF } from "./placement.mts";
import { type SeedContext } from "./seed.mts";

export async function seedLessonLimit({ goal }: SeedContext) {
  const { lesson } = await prisma.planItem.findFirstOrThrow({
    orderBy: { position: "asc" },
    select: { lesson: { select: { id: true } } },
    where: {
      kind: "lesson",
      lesson: { contentStatus: "completed", visibility: "public" },
      plan: { goalId: goal.id },
      status: "todo",
    },
  });

  if (!lesson) {
    throw new Error("Expected an unopened written lesson for the lesson limit");
  }

  return `/learn/${lesson.id}`;
}

function findMatchQuestion({ language, question }: { language: string; question: string }) {
  return prisma.item.findFirstOrThrow({
    orderBy: { id: "asc" },
    where: {
      content: { equals: question, path: ["question"] },
      examBlueprintId: null,
      format: "matchPairs",
      language,
      retiredAt: null,
    },
  });
}

export async function seedCourseMatch({ goal, now }: SeedContext) {
  const item = await findMatchQuestion({ language: goal.language, question: COURSE_MATCH_PROOF });
  const { skills } = parsePlanGraph(goal.plan?.graph);
  const index = skills.findIndex(({ skillId }) => skillId === item.skillId);

  if (skills.length < 2 || index === -1) {
    throw new Error("Expected the stock-market match question in Pedro's placement bank");
  }

  const confirmation = await prisma.item.findFirstOrThrow({
    orderBy: { id: "asc" },
    select: { id: true },
    where: { format: "order", language: goal.language, retiredAt: null, skillId: item.skillId },
  });

  const itemIds = [item.id, confirmation.id];

  const topics = skills.map((skill) => ({
    askable: true,
    chapter: skill.area ?? null,
    id: skill.skillId,
    itemIds: skill.skillId === item.skillId ? itemIds : [],
    lessons: skill.lessons,
    sectionTitle: skill.area ?? null,
  }));

  const placementTest = {
    attempt: {
      id: crypto.randomUUID(),
      partStartedAt: now.toISOString(),
      search: { position: index / (topics.length - 1), questions: itemIds.length, topics },
    },
    result: null,
  };

  await prisma.goal.update({
    data: { details: { ...(isJsonObject(goal.details) ? goal.details : {}), placementTest } },
    where: { id: goal.id },
  });

  return "/today";
}

export async function seedFocusMatch({ goal }: SeedContext) {
  const item = await findMatchQuestion({
    language: goal.language,
    question: "Match each way of producing to the labor relation it relied on.",
  });

  const graph = parsePlanGraph(goal.plan?.graph);
  const topic = graph.skills.find(({ skillId }) => skillId === item.skillId);

  if (!topic || !goal.plan || !isJsonObject(item.content)) {
    throw new Error("Expected the production and labor match question in Ana's plan");
  }

  const skill = await skillFixture({ language: goal.language, name: topic.name });

  await itemFixture({
    content: item.content,
    examBlueprintId: goal.examBlueprintId,
    field: item.field,
    format: item.format,
    language: item.language,
    skillId: skill.id,
  });

  await prisma.$transaction([
    prisma.planItem.deleteMany({ where: { planId: goal.plan.id } }),
    prisma.plan.update({
      data: { graph: { ...graph, skills: [{ ...topic, skillId: skill.id }] } },
      where: { id: goal.plan.id },
    }),
  ]);

  return "/focus-test";
}

export async function seedNumberedPractice({ goal, localDate, userId }: SeedContext) {
  await prisma.studySession.deleteMany({ where: { localDate, userId } });

  const session = await studySessionFixture({
    goalId: goal.id,
    localDate,
    planVersion: goal.plan?.version,
    userId,
  });

  const skill = await skillFixture({ name: "Mental arithmetic" });

  const items = await Promise.all([
    itemFixture({ content: choiceItemContent("What is 12 multiplied by 5?"), skillId: skill.id }),
    itemFixture({ content: choiceItemContent("What is half of 42?"), skillId: skill.id }),
  ]);

  await Promise.all(
    items.map(({ id }, position) =>
      studySessionBlockFixture({
        estimatedMinutes: 3,
        kind: "practice",
        payload: { goalId: goal.id, itemIds: [id], skillIds: [skill.id] },
        position,
        sessionId: session.id,
      }),
    ),
  );

  return "/today";
}
