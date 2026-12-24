import { schoolClassSchema } from "@zoonk/ai/tasks/schools/school-class-schema";
import classes from "./classes.json" with { type: "json" };

/** Classes as teachers have them, one in Portuguese and one in English, in the order the prompt shows them. */
export const LINES = schoolClassSchema.parse(classes.lines);
export const RATIOS = schoolClassSchema.parse(classes.ratios);
