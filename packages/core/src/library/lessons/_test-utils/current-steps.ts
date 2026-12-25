import { db } from "@zoonk/db";
import { CURRENT_STEPS } from "../lesson-versions";

export function currentSteps(lessonId: string) {
  return db.query.steps.findMany({
    orderBy: { position: "asc" },
    where: { lessonId, ...CURRENT_STEPS },
    with: { item: true },
  });
}
