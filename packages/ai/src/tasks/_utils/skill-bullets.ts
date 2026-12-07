export function formatSkillBullets(skills: readonly string[]): string {
  return skills.map((skill) => `\n- ${skill}`).join("");
}
