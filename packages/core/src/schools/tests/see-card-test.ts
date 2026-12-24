import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type AssignmentContent } from "../work/assignment-content";
import { readTest } from "./hold-test";

/** A given test as its teacher asks it, one question at a time, to a class holding up cards. */
export const seeCardTest = defineSchoolRead({
  area: "work",
  forChangers: true,
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeCardTest",
  notOnPhone: "step",
  output: z
    .object({
      classId: z.string(),
      classSubjectId: z.string(),
      content: z.custom<AssignmentContent<"quickCheck">>(),
      title: z.string(),
    })
    .nullable(),
  run: async ({ db }, { assignmentId }) => {
    const test = await readTest(db, assignmentId);

    if (!test?.isGiven || test.rules.way !== "cards") {
      return null;
    }

    const { content, row } = test;

    return {
      classId: row.classId,
      classSubjectId: row.classSubjectId,
      content,
      title: row.title ?? "",
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
