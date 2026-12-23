import { betterAuth } from "better-auth/minimal";
import { bearer } from "better-auth/plugins";
import { createEmailDeletionReauthentication } from "./email-deletion-reauthentication";
import { createEmailOTPPlugin } from "./email-otp-plugin";
import { guestPlugin } from "./plugins/guest";
import { oAuthPlugins } from "./plugins/oauth";
import { baseAuthConfig, baseAuthPlugins, signInDatabaseHooks } from "./server";

export const auth = betterAuth({
  ...baseAuthConfig,
  databaseHooks: signInDatabaseHooks,
  emailAndPassword: {
    enabled: true,
    password: {
      hash: async (password) => password,
      verify: async ({ hash, password }) => hash === password,
    },
  },
  plugins: [
    ...baseAuthPlugins,
    bearer(),
    createEmailOTPPlugin({ storeOTP: "encrypted" }),
    ...oAuthPlugins,
    guestPlugin(),
  ],
});

/** Vitest aliases the package root to this module, so it mirrors the production export without Next's cookie context. */
export const reauthorizeEmailForAccountDeletion = createEmailDeletionReauthentication({
  rateLimit: { enabled: false },
  storeOTP: "encrypted",
});
