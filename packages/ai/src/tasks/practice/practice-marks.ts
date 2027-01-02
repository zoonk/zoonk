import { z } from "zod";

export const PRACTICE_DANGERS = ["selfHarm", "violence", "harassment"] as const;
export type PracticeDanger = (typeof PRACTICE_DANGERS)[number];

export const PRACTICE_MISSES = ["none", "what", "when", "cost", "sure"] as const;
export type PracticeMiss = (typeof PRACTICE_MISSES)[number];

export const practiceMarksSchema = z.object({
  answered: z.boolean(),
  apologized: z.boolean(),
  asked: z.boolean(),
  askedLimit: z.boolean(),
  blamed: z.boolean(),
  fits: z.boolean(),
  goalsBroken: z.array(z.int()),
  goalsMet: z.array(z.int()),
  misses: z.enum(PRACTICE_MISSES),
  offered: z.boolean(),
  pleaded: z.boolean(),
  promised: z.boolean(),
  repeated: z.boolean(),
  rude: z.boolean(),
  untrue: z.boolean(),
  worse: z.array(z.int()),
});

export type PracticeMarks = z.infer<typeof practiceMarksSchema>;

export const NO_MARKS: PracticeMarks = {
  answered: false,
  apologized: false,
  asked: false,
  askedLimit: false,
  blamed: false,
  fits: false,
  goalsBroken: [],
  goalsMet: [],
  misses: "none",
  offered: false,
  pleaded: false,
  promised: false,
  repeated: false,
  rude: false,
  untrue: false,
  worse: [],
};
