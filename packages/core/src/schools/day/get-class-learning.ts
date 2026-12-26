import "server-only";
import { type z } from "zod";
import { askSchool } from "../access/run-school-capability";
import { seeClassLearning } from "./see-class-learning";

export async function getClassLearning({ classSubjectId }: { classSubjectId: string }) {
  "use cache: private";

  const answer = await askSchool(seeClassLearning, { classSubjectId });
  return answer.status === "ready" ? answer.data : null;
}

export type ClassLearningView = z.output<typeof seeClassLearning.output>;
