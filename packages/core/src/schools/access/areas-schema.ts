import { z } from "zod";
import { SCHOOL_AREAS } from "./areas";

const actionSchema = z.enum(["change", "see"]).meta({ id: "SchoolAreaAction" });

/** What somebody may open. An area that isn't theirs isn't there. */
export const schoolAreasSchema = z
  .partialRecord(z.enum(Object.keys(SCHOOL_AREAS)), actionSchema)
  .meta({ id: "SchoolAreas" });
export type SchoolAreas = z.output<typeof schoolAreasSchema>;
