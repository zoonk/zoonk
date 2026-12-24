import {
  SCHOOL_POINTS,
  SCHOOL_QUERY_KINDS,
  SCHOOL_SPLITS,
  SCHOOL_TIMES,
} from "@zoonk/ai/tasks/schools/school-query-words";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MOST_CLASSES = 60;
const MOST_KEYS = 40;
export const MAX_TOPIC = 80;
const keys = z.array(z.string().min(1).max(MOST_KEYS)).max(MOST_KEYS);

const splitSchema = z.enum(SCHOOL_SPLITS).meta({ id: "SchoolSplit" });

/**
 * Every question our code can answer. Whoever wrote it, a model or a page, each number is read as the person
 * asking, so one that was made up says nothing more than they could already see.
 */
export const schoolQuerySchema = z
  .strictObject({
    by: splitSchema,
    classIds: z.array(uuidSchema()).max(MOST_CLASSES),
    gradeKeys: keys,
    kind: z.enum(SCHOOL_QUERY_KINDS),
    /** Which of the parts it looks for. */
    point: z.enum(SCHOOL_POINTS).nullable(),
    subjectKeys: keys,
    /** The one now when it's null. */
    termKey: z.string().max(MOST_KEYS).nullable(),
    /** What to teach, by its words or its code. Only for a question about a topic. */
    topic: z.string().trim().min(1).max(MAX_TOPIC).nullable(),
    when: z.enum(SCHOOL_TIMES).nullable(),
  })
  .meta({ id: "SchoolQuery" });

export type SchoolQuery = z.output<typeof schoolQuerySchema>;
