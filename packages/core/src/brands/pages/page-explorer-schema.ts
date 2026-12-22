import { z } from "zod";
import { MAX_BARS, MAX_STOPS, PAGE_LIMITS } from "./page-limits";

const line = z.string().trim().min(1).max(PAGE_LIMITS.line);
const label = z.string().trim().min(1).max(PAGE_LIMITS.label);

/** The thing to play with as someone sends it, before anything tries to draw it. */
export const pageExplorerSchema = z.strictObject({
  bars: z
    .array(z.strictObject({ label, levels: z.array(z.number()).max(MAX_STOPS) }))
    .max(MAX_BARS),
  control: z.strictObject({ label, stops: z.array(label).max(MAX_STOPS) }),
  says: z.array(line).max(MAX_STOPS),
  start: z.int(),
  subject: label,
  title: line,
});
