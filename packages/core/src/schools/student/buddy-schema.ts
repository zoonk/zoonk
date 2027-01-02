import { BuddyKind } from "@zoonk/db/enums";
import { z } from "zod";
import { BUDDY_NAME_MAX_LENGTH } from "../../profile/buddy-name-limit";

/** A student's own buddy. `name` is null for the buddy's own, which each language says its way. */
export const studentBuddySchema = z
  .object({
    kind: z.enum(BuddyKind),
    name: z.string().trim().min(1).max(BUDDY_NAME_MAX_LENGTH).nullable(),
  })
  .meta({ id: "StudentBuddy" });
