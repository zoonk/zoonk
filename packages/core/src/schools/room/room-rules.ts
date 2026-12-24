import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** `Assignment.rules` of a check the whole room answered. */
export const roomRulesSchema = z.object({
  /** How many hands went up for each choice, by question. Nobody's name is on a hand. */
  hands: z.record(z.string(), z.array(z.int().min(0))).default({}),
  /** The tables of a race, by enrollment. */
  teams: z.array(z.array(uuidSchema())).default([]),
});

export type RoomRules = z.infer<typeof roomRulesSchema>;

export function readRoomRules(rules: unknown): RoomRules {
  return roomRulesSchema.safeParse(rules).data ?? { hands: {}, teams: [] };
}
