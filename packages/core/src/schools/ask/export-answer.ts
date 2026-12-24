import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange } from "../access/define-school-capability";
import { schoolQuerySchema } from "./school-query";

/**
 * Lets somebody take an answer out as a table, and writes down that they did. The numbers are read by
 * `runSchoolQuery` as that same person, so this holds none.
 */
export const exportAnswer = defineSchoolChange({
  area: "exports",
  input: z.strictObject({ query: schoolQuerySchema, schoolId: uuidSchema() }),
  name: "exportAnswer",
  notOnPhone: "records",
  output: z.object({}),
  run: async (_, { query }) => ({ after: { asked: query }, before: null, output: {} }),
  target: ({ schoolId }) => ({ school: schoolId }),
});
