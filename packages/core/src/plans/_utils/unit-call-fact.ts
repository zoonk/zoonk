import { z } from "zod";

export const unitCallFactSchema = z.object({ minutes: z.int().positive() });

const unitCallFactsSchema = z.object({ unitCall: unitCallFactSchema });

export function readUnitCallFact(facts: unknown) {
  return unitCallFactsSchema.safeParse(facts).data?.unitCall;
}
