import "server-only";
import { z } from "zod";
import { type ReadsOf } from "../access/in-schools";
import { getFullName } from "../day/shown-name";
import { type WorkDecision } from "./work-decision";

/** Who wrote back about a student's work. */
export const replyTeacherSchema = z
  .object({ id: z.string(), name: z.string() })
  .meta({ id: "ReplyTeacher" });

/** Null once nobody at the school goes by it. */
export async function findReplyTeacher(
  db: ReadsOf<"schoolPeople">,
  decision: WorkDecision | null,
): Promise<z.output<typeof replyTeacherSchema> | null> {
  const teacher = decision
    ? await db.query.schoolPeople.findFirst({ where: { id: decision.byId } })
    : undefined;

  return teacher ? { id: teacher.id, name: getFullName(teacher) } : null;
}
