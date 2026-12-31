import { examDocumentSchema } from "@zoonk/core/exams/exam-document-schema";
import { GoalKind, ResearchUploadReason } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const uploadRequestSchema = z
  .object({
    examDocument: examDocumentSchema,
    goalId: uuidSchema(),
    goalKind: z.enum(GoalKind),
    language: z
      .string()
      .meta({ description: "The goal's language, to send with uploads as `language`" }),
    reason: z
      .enum(ResearchUploadReason)
      .meta({
        description:
          "`noOfficialSource`: research found no official notice or source. `unverified`: research found documents but couldn't read the exam's details from them, because they didn't match the exam or the reading failed. `classMaterial`: a teacher's test that only the class's material describes",
      }),
    unreadableUpload: z
      .object({ title: z.string() })
      .nullable()
      .meta({
        description:
          "The latest upload that answered this request and yielded no readable text. Null when there is none",
      }),
  })
  .meta({ id: "ResearchUploadRequest" });
