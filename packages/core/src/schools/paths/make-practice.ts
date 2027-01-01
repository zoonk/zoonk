import "server-only";

/**
 * Asks for more questions on these skills, for what a path has too few of. `notYet`: nobody writes them on a press, so
 * the activity stays as it is.
 */
// oxlint-disable-next-line typescript/require-await -- What writes them is asked from here, and its callers already wait.
export async function askForPractice(_asked: {
  classSubjectId: string;
  skillIds: readonly string[];
}): Promise<"asked" | "notYet"> {
  return "notYet";
}

/** The skills somebody is writing questions on now. */
// oxlint-disable-next-line typescript/require-await -- The same.
export async function listSkillsBeingMade(_skillIds: readonly string[]): Promise<Set<string>> {
  return new Set();
}
