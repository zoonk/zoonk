import "server-only";

/**
 * Asks for more questions on these skills, for what a path has too few of. `notYet`: nobody writes them on a press, so
 * the activity stays as it is.
 */
export async function askForPractice(_asked: {
  classSubjectId: string;
  skillIds: readonly string[];
}): Promise<"asked" | "notYet"> {
  return "notYet";
}

/** The skills somebody is writing questions on now. */
export async function listSkillsBeingMade(_skillIds: readonly string[]): Promise<Set<string>> {
  return new Set();
}
