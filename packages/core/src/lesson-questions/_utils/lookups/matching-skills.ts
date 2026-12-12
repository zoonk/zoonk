import { type SyllabusInput } from "../../../view-models/syllabus/_utils/syllabus-input";

export function matchingSkills(
  { skills, items, skippedAreas }: Pick<SyllabusInput, "items" | "skills" | "skippedAreas">,
  matches: (area: string) => boolean,
): string[] {
  const included = (area: string) => !skippedAreas.includes(area) && matches(area);

  return [
    ...skills.filter((skill) => included(skill.area)).map((skill) => skill.skillId),
    ...items.flatMap((item) =>
      item.subject && item.skillId && included(item.subject.area) ? [item.skillId] : [],
    ),
  ];
}
