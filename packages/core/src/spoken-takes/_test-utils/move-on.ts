import { countHeldTakes } from "../_utils/count-held-takes";

/**
 * The learner moved past every take still held, as their next answer, the end of the lesson or
 * round, or the daily sweep would: each counts as its grade would have.
 */
export function moveOnFromHeldTakes(userId: string): Promise<number> {
  return countHeldTakes({ userId, where: (take) => take.userId.eq(userId) });
}
