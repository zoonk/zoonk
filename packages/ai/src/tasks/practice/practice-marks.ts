import { z } from "zod";

export const PRACTICE_DANGERS = ["selfHarm", "violence", "harassment"] as const;
export type PracticeDanger = (typeof PRACTICE_DANGERS)[number];

export const practiceMarksSchema = z.object({
  apologized: z.boolean(),
  asked: z.boolean(),
  askedLimit: z.boolean(),
  blamed: z.boolean(),
  fits: z.boolean(),
  goalsBroken: z.array(z.int()),
  goalsMet: z.array(z.int()),
  offered: z.boolean(),
  pleaded: z.boolean(),
  promised: z.boolean(),
  repeated: z.boolean(),
  rude: z.boolean(),
  untrue: z.boolean(),
  worse: z.array(z.int()),
});

/** What somebody did in one line, judged from its words alone. Core's rules turn it into a mood. */
export type PracticeMarks = z.infer<typeof practiceMarksSchema>;

export const NO_MARKS: PracticeMarks = {
  apologized: false,
  asked: false,
  askedLimit: false,
  blamed: false,
  fits: false,
  goalsBroken: [],
  goalsMet: [],
  offered: false,
  pleaded: false,
  promised: false,
  repeated: false,
  rude: false,
  untrue: false,
  worse: [],
};
