import { type SubjectLabel } from "../_utils/subject-labels";
import { type WritingPrompt } from "../essays/writing-contract";
import { type MockConditions } from "./mock-contract";

/** The tasks actually sat, in sitting order, including a test sharing an objective paper's clock. */
export function mockWritingPlace({
  conditions,
  writtenName,
}: {
  conditions: MockConditions;
  writtenName: SubjectLabel;
}) {
  const parts = new Map(
    conditions.writtenParts?.flatMap((part) =>
      part.tasks.flatMap((task) => task.itemIds.map((id) => [id, part.name] as const)),
    ),
  );

  const ids = conditions.sections.flatMap((section) => {
    for (const id of section.essays) {
      if (section.name && !parts.has(id)) {
        parts.set(id, section.name);
      }
    }

    return section.essays;
  });

  const byPart = Map.groupBy(ids, (id) => parts.get(id));

  return <T extends { area: string | null; itemId: string; writing?: WritingPrompt }>(
    item: T,
  ): T => {
    const part = parts.get(item.itemId);
    const group = byPart.get(part);

    if (!group || !item.writing) {
      return item;
    }

    const source = part ?? item.writing.part ?? item.area;
    const name = source && writtenName(source);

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
