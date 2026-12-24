import { z } from "zod";
import { SCHOOL_AREAS } from "./areas";

/** What somebody may open. An area that isn't theirs isn't there. */
export const schoolAreasSchema = z.partialRecord(
  z.enum(Object.keys(SCHOOL_AREAS)),
  z.enum(["change", "see"]),
);
