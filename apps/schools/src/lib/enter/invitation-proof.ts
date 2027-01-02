import { z } from "zod";

const MAX_SENT = 100;

/** What shows that somebody was invited: the link in their message, or the code they were told. */
export const invitationProofSchema = z.union([
  z.strictObject({ code: z.string().max(MAX_SENT) }),
  z.strictObject({ link: z.string().max(MAX_SENT) }),
]);
