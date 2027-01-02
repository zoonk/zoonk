import { type SchoolArea } from "@zoonk/core/schools/access/areas";

/** Where the most a role may do is take the numbers out, and nobody changes them. */
export const isTakenOut = (area: SchoolArea) => area === "exports" || area === "results";
