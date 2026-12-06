export type RequiredSkill = {
  key: string;
  name: string;
  description: string;
  /** With `MATERIAL`, the outline keeps to the plan's lessons for it. */
  lessons?: number;
  /** An exam's subject, which its chapter keeps to. */
  area?: string | null;
};

export type ExtendSkill = RequiredSkill & {
  chapters: { lessons: string[]; title: string }[];
  lessons: number;
};

function formatSkillKey(skill: RequiredSkill): string {
  return skill.area ? `${skill.key} [${skill.area}]` : skill.key;
}

export function formatRequiredSkills(skills: readonly RequiredSkill[]): string {
  return skills.length === 0
    ? "none"
    : skills
        .map((skill) => {
          const lessons = skill.lessons ? ` (about ${skill.lessons} lessons)` : "";
          return `\n- ${formatSkillKey(skill)}: ${skill.name}. ${skill.description}${lessons}`;
        })
        .join("");
}

function formatExtendSkill(skill: ExtendSkill): string {
  const chapters = skill.chapters
    .map((chapter) => `\n  - ${chapter.title}: ${chapter.lessons.join("; ")}`)
    .join("");

  return `\n- ${formatSkillKey(skill)}: ${skill.name}. ${skill.description}\n  Chapters so far:${chapters}\n  Lessons in the next chapter: ${skill.lessons}`;
}

export function formatExtendSkills(skills: readonly ExtendSkill[]): string {
  return skills.length === 0 ? "none" : skills.map((skill) => formatExtendSkill(skill)).join("");
}

export function formatTitles(titles: readonly string[]): string {
  return titles.length === 0 ? "none" : titles.map((title) => `\n- ${title}`).join("");
}
