import "server-only";
import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { defineSchoolRead } from "../access/define-school-capability";
import { listQuestionTexts } from "./given-rows";
import { nameLessons } from "./name-lessons";
import { openWords } from "./own-words";
import { findReplyTeacher, replyTeacherSchema } from "./reply-teacher";
import { findSelfInClass } from "./student-in-class";
import { findLatestTry, isWorkDone, readWorkDecision } from "./work-decision";

const replySchema = z.object({
  /** What they wrote, with what the teacher made of it. */
  answers: z.array(
    z.object({ id: z.string(), isRight: z.boolean(), question: z.string(), text: z.string() }),
  ),
  from: replyTeacherSchema.nullable(),
  isDone: z.boolean(),
  kind: z.enum(["lesson", "practice"]),
  lessonId: z.string().nullable(),
  picture: lessonIconSchema,
  title: z.string(),
  words: z.string(),
});

export type OwnReply = z.output<typeof replySchema>;

/** What a teacher wrote back about a lesson or practice. Null when they haven't. */
export const seeOwnReply = defineSchoolRead({
  area: "learning",
  audiences: ["student"],
  complete: async (seen) => {
    const [named = null] = await nameLessons(seen ? [seen] : []);
    return named;
  },
  input: z.strictObject({ assignmentId: uuidSchema() }),
  isOnPhone: true,
  name: "seeOwnReply",
  needsLessons: true,
  output: replySchema.nullable(),
  run: async (given, { assignmentId }) => {
    const { db } = given;
    const found = await findSelfInClass(given);

    const assignment = foundRow(
      await db.query.assignments.findFirst({ where: { id: assignmentId } }),
    );

    const { kind, lessonId, title } = assignment;

    if (!found || (kind !== "lesson" && kind !== "practice")) {
      return null;
    }

    const tries = await db.query.works.findMany({
      where: { assignmentId, enrollmentId: found.student.id },
      with: { answers: { orderBy: { answeredAt: "asc" }, where: { words: { isNotNull: true } } } },
    });

    const replied = findLatestTry(tries.filter(({ reply, sentAt }) => reply && sentAt));

    if (!replied?.reply) {
      return null;
    }

    const texts = listQuestionTexts(assignment);

    return {
      answers: replied.answers.flatMap(({ id, markedById, questionKey, verdict, words }) =>
        words && markedById
          ? [
              {
                id,
                isRight: verdict === "right",
                question: texts.get(questionKey) ?? "",
                text: openWords(words).filter(Boolean).join("\n"),
              },
            ]
          : [],
      ),
      from: await findReplyTeacher(db, readWorkDecision(replied)),
      isDone: isWorkDone(tries),
      kind,
      lessonId,
      picture: null,
      title: title ?? "",
      words: replied.reply,
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
