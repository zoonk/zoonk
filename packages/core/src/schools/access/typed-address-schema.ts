import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MAX_ADDRESS = 200;

/** What somebody with no code at hand types, and a new id of the device's own each time they start. */
export const typedAddressSchema = z.strictObject({
  address: z.string().trim().min(1).max(MAX_ADDRESS),
  attemptId: uuidSchema(),
});
