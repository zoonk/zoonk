import "server-only";
import { type z } from "zod";
import { askSchool } from "../access/run-school-capability";
import { seeDiary } from "./see-diary";

export async function getDiary(asked: z.input<typeof seeDiary.input>) {
  "use cache: private";

  return askSchool(seeDiary, asked);
}
