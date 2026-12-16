import { type SubjectLabel } from "../_utils/subject-labels";
import { type MockResult, type MockShape } from "./mock-contract";

export function nameMockResult({ nameOf, result }: { nameOf: SubjectLabel; result: MockResult }) {
  const groups = Map.groupBy(result.areas, ({ name }) => nameOf(name));
  // Two separately scored areas must stay distinct, even if both match the same subject.
  const label = (name: string) => (groups.get(nameOf(name))?.length === 1 ? nameOf(name) : name);

  return {
    label,
    result: {
      ...result,
      areas: result.areas.map((area) => ({ ...area, name: label(area.name) })),
      topics: result.topics.map((topic) => ({ ...topic, area: topic.area && label(topic.area) })),
    },
  };
}

export function nameMockShape(shape: MockShape | null, nameOf: SubjectLabel) {
  return shape?.area ? { ...shape, area: nameOf(shape.area) } : shape;
}
