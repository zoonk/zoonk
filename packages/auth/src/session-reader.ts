import { betterAuth } from "better-auth/minimal";
import { bearer } from "better-auth/plugins/bearer";
import { sessionOptions } from "./session-options";

const text = { input: false, required: false, type: "string" } as const;

/**
 * Only reads a session: `reader.api.getSession`, for a page that needs who's asking. The full `auth`
 * loads Stripe, passkeys and an OAuth server for it. The fields are the ones its plugins add, and
 * `session-reader.test.ts` checks that both answer the same.
 */
export const sessionReader = betterAuth({
  ...sessionOptions,
  plugins: [bearer()],
  session: {
    ...sessionOptions.session,
    additionalFields: {
      ...sessionOptions.session.additionalFields,
      activeOrganizationId: text,
      impersonatedBy: text,
    },
  },
  user: {
    additionalFields: {
      banExpires: { input: false, required: false, type: "date" },
      banReason: text,
      banned: { defaultValue: false, input: false, required: false, type: "boolean" },
      isAnonymous: { defaultValue: false, input: false, required: false, type: "boolean" },
      role: text,
      stripeCustomerId: text,
      username: text,
    },
  },
});
