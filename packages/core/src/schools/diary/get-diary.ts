import "server-only";
import { type z } from "zod";
import { askSchool } from "../access/run-school-capability";
import { seeDiary, seeHasDiary } from "./see-diary";

export async function getDiary(asked: z.input<typeof seeDiary.input>) {
  "use cache: private";

  return askSchool(seeDiary, asked);
}

export async function getHasDiary({ classId }: { classId: string }): Promise<boolean> {
  "use cache: private";

  const answer = await askSchool(seeHasDiary, { classId });
  return answer.status === "ready" && answer.data.hasDiary;
}
