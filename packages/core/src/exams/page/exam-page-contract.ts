import { z } from "zod";
import { examPaySchema } from "../../library/exams/exam-pay-contract";
import { examWorthSchema } from "../exam-worth-contract";

const examPageSubjectSchema = z
  .object({
    name: z.string(),
    onlyFor: z
      .array(z.string())
      .meta({
        description: "The options whose candidates alone sit the subject; empty when everyone does",
      }),
    questions: z
      .int()
      .positive()
      .nullable()
      .meta({ description: "How many questions the notice says it has; null when it doesn't say" }),
    topics: z
      .array(z.string())
      .meta({
        description:
          "What the notice says it covers, without its numbering: its headings or top items when it has several, else its topics. An item that runs on is named by how it starts",
      }),
  })
  .meta({ id: "ExamPageSubject" });

const examPageChoiceSchema = z
  .object({
    fewest: z.int().min(0).meta({ description: "The least a candidate takes" }),
    name: z.string(),
    options: z.array(examPageSubjectSchema),
    take: z
      .int()
      .positive()
      .nullable()
      .meta({
        description:
          "The most a candidate takes; null when some options are taken only together, so no number is right for all",
      }),
  })
  .meta({ id: "ExamPageChoice" });

const examPagePartSchema = z
  .object({
    choices: z
      .array(examPageChoiceSchema)
      .meta({ description: "What candidates pick between: nobody studies every option" }),
    name: z.string().nullable().meta({ description: "Null when the notice names no parts" }),
    questions: z.int().positive().nullable(),
    subjects: z.array(examPageSubjectSchema).meta({ description: "What every candidate sits" }),
  })
  .meta({ id: "ExamPagePart" });

const noticeFields = {
  board: z.string().nullable().meta({ description: "Who runs the exam" }),
  examDate: z.iso
    .date()
    .nullable()
    .meta({ description: "The next exam day an official document names; null when none is ahead" }),
  examDateExpected: z
    .boolean()
    .meta({ description: "The document calls the day probable, so it can still move" }),
  lastYear: z
    .int()
    .nullable()
    .meta({
      description:
        "With no exam day ahead, the year it was last held, which says how old its pay and its subjects are; null otherwise",
    }),
  noticeUrl: z.string().nullable().meta({ description: "The official notice, on its own site" }),
  parts: z
    .array(examPagePartSchema)
    .meta({ description: "What's on the test, as the notice splits it" }),
  pay: examPaySchema
    .nullable()
    .meta({
      description:
        "What the notice says the job pays before taxes someone who starts in it; null when it doesn't say, when the exam fills no job, and until the notice was checked for it",
    }),
  worth: examWorthSchema,
};

const examPageJobSchema = z
  .object({
    ...noticeFields,
    id: z
      .string()
      .meta({
        description: "The same in every language: a goal for this job has it as its `examJobId`",
      }),
    name: z
      .string()
      .meta({ description: "As its notice names it. Starting it sends this as the start's `job`" }),
    questions: z
      .int()
      .positive()
      .nullable()
      .meta({ description: "How many questions its notice says it has in all" }),
  })
  .meta({ id: "ExamPageJob" });

/** More than these would push the page's own words off the first screen, so one start asks which. */
export const MAX_JOB_STARTS = 4;

export const examPageSchema = z
  .object({
    ...noticeFields,
    jobs: z
      .array(examPageJobSchema)
      .meta({
        description: `The jobs, phases or papers the exam is taken for, each with what its own notice says: two to ${MAX_JOB_STARTS} each start from a button of their own, the exam's one start is for a single one, and with more it asks which. Beside them, the page's other fields say what all of them share, or null, and \`parts\` lists every one's under its name. Empty when the exam is one`,
      }),
  })
  .meta({ id: "ExamPage" });

export type ExamPage = z.infer<typeof examPageSchema>;
export type ExamPageJob = ExamPage["jobs"][number];
export type ExamPageSubject = z.infer<typeof examPageSubjectSchema>;
