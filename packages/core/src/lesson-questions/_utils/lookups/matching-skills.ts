import { type SyllabusInput } from "../../../view-models/syllabus/_utils/syllabus-input";

export function matchingSkills(
  { skills, items }: Pick<SyllabusInput, "items" | "skills">,
  matches: (area: string) => boolean,
): string[] {
  return [
    ...skills.filter((skill) => matches(skill.area)).map((skill) => skill.skillId),
    ...items.flatMap((item) =>
      item.subject && item.skillId && matches(item.subject.area) ? [item.skillId] : [],
    ),
  ];
}
