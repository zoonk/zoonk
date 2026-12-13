import { parsePlanGraph } from "../../../packages/core/src/plans/path/plan-state.ts";
import { type ItemFormat, prisma } from "../../../packages/db/src/index.ts";
import { itemFixture, skillFixture } from "../../../packages/testing/src/fixtures/skills.ts";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { COURSE_MATCH_PROOF } from "./placement.mts";
import { type SeedContext } from "./seed.mts";

function findBankQuestion({
  format,
  language,
  question,
}: {
  format: ItemFormat;
  language: string;
  question: string;
}) {
  return prisma.item.findFirstOrThrow({
    orderBy: { id: "asc" },
    where: {
      content: { equals: question, path: ["question"] },
      examBlueprintId: null,
      format,
      language,
      retiredAt: null,
    },
  });
}

export async function seedCourseMatch({ goal, now }: SeedContext) {
  const item = await findBankQuestion({
    format: "matchPairs",
    language: goal.language,
    question: COURSE_MATCH_PROOF,
  });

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

export async function seedFocusQuestion({ goal, state }: SeedContext) {
  const selectAll = state === "focus-select-all";

  const item = await findBankQuestion({
    format: selectAll ? "multipleChoice" : "matchPairs",
    language: goal.language,
    question: selectAll
      ? "Which of these speeds are the same as 72 km/h?"
      : "Match each way of producing to the labor relation it relied on.",
  });

  const graph = parsePlanGraph(goal.plan?.graph);
  const topic = graph.skills.find(({ skillId }) => skillId === item.skillId);

  if (!topic || !goal.plan || !isJsonObject(item.content)) {
    throw new Error(`Expected the ${state} question in Ana's plan`);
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
