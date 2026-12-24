import "server-only";
import { OPTION_LETTERS } from "@zoonk/ai/tasks/items/item-schemas";
import { jsonAt, prisma } from "@zoonk/db";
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
  const quoted = prisma.orm.public.Item.where({ examBlueprintId })
    .where((item, tools) => jsonAt(tools, item.content, ["quoted"]).eq(true))
    .with((items) => publicOnly && items.where(getPublicItemFilter()))
    .orderBy((item) => item.id.asc())
    .limit(MAX_EXAMPLES)
    .select("content");

  const [own, other] = await Promise.all([
    quoted.where((item) => item.skillId.in([...skillIds])).all(),
    quoted.all(),
  ]);

  const texts = [...own, ...other].flatMap((row) => toExampleText(row.content) ?? []);
  return [...new Set(texts)].slice(0, MAX_EXAMPLES);
}
