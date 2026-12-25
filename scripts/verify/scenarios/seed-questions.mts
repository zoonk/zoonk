import { parsePlanGraph } from "../../../packages/core/src/plans/path/plan-state.ts";
import {
  type ItemFormat,
  db,
  eq,
  foundRow,
  jsonAt,
  tables,
} from "../../../packages/db/src/index.ts";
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
  return db.query.items
    .findFirst({
      orderBy: { id: "asc" },
      where: {
        RAW: (row) => jsonAt(row.content, ["question"]).eq(question),
        examBlueprintId: { isNull: true },
        format,
        language,
        retiredAt: { isNull: true },
      },
    })
    .then(foundRow);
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

  const confirmation = foundRow(
    await db.query.items.findFirst({
      columns: { id: true },
      orderBy: { id: "asc" },
      where: {
        format: "order",
        language: goal.language,
        retiredAt: { isNull: true },
        skillId: item.skillId,
      },
    }),
  );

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

  await db
    .update(tables.goals)
    .set({ details: { ...(isJsonObject(goal.details) ? goal.details : {}), placementTest } })
    .where(eq(tables.goals.id, goal.id))
    .returning({ id: tables.goals.id })
    .then(foundRow);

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

  await db.transaction(async (tx) => {
    await tx.delete(tables.planItems).where(eq(tables.planItems.planId, planId));

    await tx
      .update(tables.plans)
      .set({ graph: { ...graph, skills: [{ ...topic, skillId: skill.id }] } })
      .where(eq(tables.plans.id, planId))
      .returning()
      .then(foundRow);
  });

  return "/focus-test";
}
