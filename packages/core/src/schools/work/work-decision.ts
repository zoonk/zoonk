import { z } from "zod";
import { MOST_STAGES } from "../places/writing-stages-schema";
import { decidedPointSchema } from "../writing/writing-points";

/** A child who is learning to write may stand at more stages than a text has steps. */
const savedPointSchema = decidedPointSchema.extend({
  level: z.int().min(1).max(MOST_STAGES).nullable(),
});

/** `Work.decision`: what the teacher said of a try. */
const workDecisionSchema = z.object({
  /** They'd like another try. */
  again: z.boolean(),
  byId: z.string(),
  /** What they made of each point of the rubric, for a text. The first read stays beside it. */
  points: z.array(savedPointSchema).optional(),
});

export type WorkDecision = z.infer<typeof workDecisionSchema>;

export function readWorkDecision(work: { decision: unknown }): WorkDecision | null {
  return workDecisionSchema.safeParse(work.decision).data ?? null;
}

/** Whether anything of the teacher's was sent about this try: words, or something about a point. */
export function hasReply(work: {
  decision: unknown;
  reply: string | null;
  sentAt: Date | null;
}): boolean {
  const points = readWorkDecision(work)?.points ?? [];
  return work.sentAt !== null && (Boolean(work.reply) || points.length > 0);
}

type Tried = { decision: unknown; state: string; try: number };

const isOpen = ({ state }: Pick<Tried, "state">) => state === "started";

export function findLatestTry<Try extends Pick<Tried, "try">>(tries: readonly Try[]): Try | null {
  return tries.toSorted((a, b) => b.try - a.try)[0] ?? null;
}

/**
 * The try a teacher reads of work that isn't a test: the latest one, or the one before it while a student has another
 * go by themselves. Nobody asked for that one, so until it ends it takes nothing back.
 */
export function findReadTry<Try extends Tried>(tries: readonly Try[]): Try | null {
  const latest = findLatestTry(tries);
  return isWorkDone(tries) ? findLatestTry(tries.filter((one) => !isOpen(one))) : latest;
}

/**
 * Whether a student has nothing left to do: they ended a try, and nobody asked for another since. One they
 * start again by themselves is their own business, and never takes back what they did.
 */
export function isWorkDone(tries: readonly Tried[]): boolean {
  const ended = findLatestTry(tries.filter((one) => !isOpen(one)));
  return ended !== null && !readWorkDecision(ended)?.again;
}
