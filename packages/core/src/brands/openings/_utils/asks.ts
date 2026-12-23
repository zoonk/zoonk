import { z } from "zod";

/** What a posting asks for, by the language it was read in. */
export const asksSchema = z.record(z.string(), z.array(z.string()));
