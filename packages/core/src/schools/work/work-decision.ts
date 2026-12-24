import { z } from "zod";

/** `Work.decision`: what the teacher said of a try. */
const workDecisionSchema = z.object({
  /** They'd like another try. */
  again: z.boolean(),
  byId: z.string(),
});

export type WorkDecision = z.infer<typeof workDecisionSchema>;

export function readWorkDecision(work: { decision: unknown }): WorkDecision | null {
  return workDecisionSchema.safeParse(work.decision).data ?? null;
}

type Tried = { decision: unknown; state: string; try: number };

export function findLatestTry<Try extends Pick<Tried, "try">>(tries: readonly Try[]): Try | null {
  return tries.toSorted((a, b) => b.try - a.try)[0] ?? null;
}

/** Whether a student has nothing left to do: they ended their latest try, and nobody asked for another. */
export function isWorkDone(tries: readonly Tried[]): boolean {
  const latest = findLatestTry(tries);
  return latest !== null && latest.state !== "started" && !readWorkDecision(latest)?.again;
}
