import { schoolClassSchema } from "@zoonk/ai/tasks/schools/school-class-schema";
import classes from "./classes.json" with { type: "json" };

/** Classes as teachers have them, in the order the prompt shows them. */
export const FLOATS = schoolClassSchema.parse(classes.floats);
export const LINES = schoolClassSchema.parse(classes.lines);
export const LUNCH = schoolClassSchema.parse(classes.lunch);
export const RATIOS = schoolClassSchema.parse(classes.ratios);
export const REVOLUTION = schoolClassSchema.parse(classes.revolution);
export const RIVERS = schoolClassSchema.parse(classes.rivers);
export const SURVEY = schoolClassSchema.parse(classes.survey);
