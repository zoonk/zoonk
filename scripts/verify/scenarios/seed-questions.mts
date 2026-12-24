import { parsePlanGraph } from "../../../packages/core/src/plans/path/plan-state.ts";
import { type ItemFormat, and, found, jsonAt, prisma } from "../../../packages/db/src/index.ts";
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
  return prisma.orm.public.Item.where((row, tools) =>
    and(
      jsonAt(tools, row.content, ["question"]).eq(question),
      row.examBlueprintId.isNull(),
      row.format.eq(format),
      row.language.eq(language),
      row.retiredAt.isNull(),
    ),
  )
    .orderBy((row) => row.id.asc())
    .firstOrThrow();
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

  const confirmation = await prisma.orm.public.Item.where({
    format: "order",
    language: goal.language,
    retiredAt: null,
    skillId: item.skillId,
  })
    .orderBy((row) => row.id.asc())
    .select("id")
    .firstOrThrow();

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

  await found(
    prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
      details: { ...(isJsonObject(goal.details) ? goal.details : {}), placementTest },
    }),
  );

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

  const planId = goal.plan.id;

  await prisma.transaction(async (tx) => {
    await tx.orm.public.PlanItem.where({ planId }).deleteAndCount();

    await found(
      tx.orm.public.Plan.where({ id: planId }).updateAll({
        graph: { ...graph, skills: [{ ...topic, skillId: skill.id }] },
      }),
    );
  });

  return "/focus-test";
}
