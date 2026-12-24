import { getDevelopmentTrustedOrigins } from "@zoonk/utils/origin";
import { betterAuth } from "better-auth/minimal";
import { oneTimeToken } from "better-auth/plugins";
import { SHARED_IP_SIGN_IN_RATE_LIMIT } from "./config";
import { createEmailDeletionReauthentication } from "./email-deletion-reauthentication";
import { createEmailOTPPlugin } from "./email-otp-plugin";
import { nextCookiesPlugin } from "./plugins/next-cookies";
import { sessionHintPlugin } from "./plugins/session-hint";
import {
  baseAuthConfig,
  baseAuthPlugins,
  fullPlugins,
  signInDatabaseHooks,
  socialProviders,
} from "./server";

const e2ePluginOverrideIds = new Set([
  "email-otp",
  "next-cookies",
  "one-time-token",
  "session-hint",
]);

export const auth = betterAuth({
  ...baseAuthConfig,
  databaseHooks: signInDatabaseHooks,
  emailAndPassword: {
    enabled: true,
    password: {
      hash: async (password: string) => password,
      verify: async ({ hash, password }: { hash: string; password: string }) => hash === password,
    },
  },
  plugins: [
    ...baseAuthPlugins,
    ...fullPlugins.filter((plugin) => !e2ePluginOverrideIds.has(plugin.id)),
    createEmailOTPPlugin({ storeOTP: "plain" }),
    oneTimeToken({ storeToken: "plain" }),
    sessionHintPlugin(),
    nextCookiesPlugin(),
  ],
  rateLimit: {
    // oxlint-disable-next-line eslint/sort-keys -- Better Auth uses the first matching rule; the catch-all must stay last.
    customRules: {
      "/sign-in/anonymous": (request) =>
        request.headers.get("x-e2e-auth-rate-limit") === "true"
          ? SHARED_IP_SIGN_IN_RATE_LIMIT
          : false,
      "/**": false,
    },
    enabled: true,
    storage: "database",
  },
  socialProviders,
  // The tests open companies' own addresses over HTTPS, while this build's own address is on localhost.
  trustedOrigins: [
    "https://appleid.apple.com",
    "https://*.zoonk.app",
    ...getDevelopmentTrustedOrigins(),
  ],
});

/** Next's E2E alias replaces the package root with this module, so it mirrors the production export. */
export const reauthorizeEmailForAccountDeletion = createEmailDeletionReauthentication({
  rateLimit: { enabled: false },
  storeOTP: "plain",
});
