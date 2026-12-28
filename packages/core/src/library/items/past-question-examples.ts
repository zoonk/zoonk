import "server-only";
import { OPTION_LETTERS } from "@zoonk/ai/tasks/items/item-schemas";
import { type Filter, db, jsonAt } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { getPublicItemFilter } from "./item-field";

const MAX_EXAMPLES = 2;

const MAX_EXAMPLE_LENGTH = 1200;

function toExampleText(content: unknown): string | null {
  if (!isJsonObject(content)) {
    return null;
  }

  const options = Array.isArray(content.options)
    ? content.options.flatMap((option) =>
        isJsonObject(option) && typeof option.text === "string" ? [option.text] : [],
      )
    : [];

  const text = [
    getString(content, "context"),
    getString(content, "question") ?? getString(content, "statement"),
    ...options.map((option, index) => `(${OPTION_LETTERS[index] ?? index + 1}) ${option}`),
  ]
    .filter(Boolean)
    .join("\n");

  return text ? text.slice(0, MAX_EXAMPLE_LENGTH) : null;
}

export async function listPastQuestionExamples({
  examBlueprintId,
  skillIds,
  publicOnly = false,
}: {
  examBlueprintId: string;
  publicOnly?: boolean;
  skillIds: readonly string[];
}): Promise<string[]> {
  const quoted = {
    ...(publicOnly ? getPublicItemFilter() : {}),
    RAW: (row) => jsonAt(row.content, ["quoted"]).eq(true),
    examBlueprintId,
  } satisfies Filter<"items">;

  const read = { columns: { content: true }, limit: MAX_EXAMPLES, orderBy: { id: "asc" } } as const;

  const [own, other] = await Promise.all([
    db.query.items.findMany({ ...read, where: { ...quoted, skillId: { in: [...skillIds] } } }),
    db.query.items.findMany({ ...read, where: quoted }),
  ]);

  const texts = [...own, ...other].flatMap((row) => toExampleText(row.content) ?? []);
  return [...new Set(texts)].slice(0, MAX_EXAMPLES);
}

/** The skill with its exam's own questions, for a writer that asks the way the exam does. */
export async function withPastQuestions<
  Skill extends { exam: { blueprintId: string | null } | null; id: string },
>(skill: Skill) {
  const examBlueprintId = skill.exam?.blueprintId;

  return examBlueprintId
    ? {
        ...skill,
        exam: {
          ...skill.exam,
          pastQuestions: await listPastQuestionExamples({ examBlueprintId, skillIds: [skill.id] }),
        },
      }
    : skill;
}
