import { getExtracted } from "next-intl/server";

/** What the picture of a goal's plan shows. The goal says which language it teaches, a different one per locale. */
export async function describePlan(goal: string) {
  const t = await getExtracted("marketing");

  return t({
    description:
      "Describes a picture of the app for screen readers: the lesson that comes next in a study plan.",
    message:
      "A plan to {goal}: the road with its numbered stages, and the next lesson with its picture.",
    values: { goal },
  });
}
