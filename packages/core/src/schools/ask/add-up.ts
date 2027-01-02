import { type QuestionFacts } from "./question-facts";

/** The whole school's in one read, or each of their classes' for whoever has no more. */
export async function addUp<Read>({
  classIds,
  facts,
  read,
}: {
  classIds: readonly string[];
  facts: QuestionFacts;
  read: (classId: string | null) => Promise<Read[] | null>;
}): Promise<Read[]> {
  const whole = await read(null);

  if (whole) {
    return whole;
  }

  const own = facts.classes.filter(({ id }) => classIds.length === 0 || classIds.includes(id));
  const each = await Promise.all(own.map(({ id }) => read(id)));
  return each.flatMap((parts) => parts ?? []);
}
