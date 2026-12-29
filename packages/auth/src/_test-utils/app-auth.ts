import { betterAuth } from "better-auth/minimal";
import { createEmailReauthentication } from "../email-reauthentication";
import { baseAuthConfig, baseAuthPlugins, fullPlugins, signInDatabaseHooks } from "../server";

/** What `@zoonk/auth` exports in production, with the origin rules Better Auth drops in tests. */
export const appAuth = {
  auth: betterAuth({
    ...baseAuthConfig,
    advanced: { ...baseAuthConfig.advanced, disableOriginCheck: false },
    databaseHooks: signInDatabaseHooks,
    plugins: [...baseAuthPlugins, ...fullPlugins],
    rateLimit: { enabled: false },
  }),
  reauthorizeEmail: createEmailReauthentication({
    rateLimit: { enabled: false },
    storeOTP: "encrypted",
  }),
};
