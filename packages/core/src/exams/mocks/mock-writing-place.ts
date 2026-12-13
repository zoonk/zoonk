import { type WritingPrompt } from "../essays/writing-contract";
import { type MockConditions } from "./mock-contract";

/** The tasks actually sat, in sitting order, including a test sharing an objective paper's clock. */
export function mockWritingPlace(conditions: MockConditions) {
  const parts = new Map(
    conditions.writtenParts?.flatMap((part) =>
      part.tasks.flatMap((task) => task.itemIds.map((id) => [id, part.name] as const)),
    ),
  );

  const ids = conditions.sections.flatMap((section) => section.essays);
  const byPart = Map.groupBy(ids, (id) => parts.get(id));

  return <T extends { area: string | null; itemId: string; writing?: WritingPrompt }>(
    item: T,
  ): T => {
    const part = parts.get(item.itemId);
    const group = byPart.get(part);

    if (!group || !item.writing) {
      return item;
    }

    const name = part ?? item.writing.part ?? item.area;

    return {
      ...item,
      area: name,
      writing: {
        ...item.writing,
        part: name,
        place: { number: group.indexOf(item.itemId) + 1, total: group.length },
      },
    };
  };
}
