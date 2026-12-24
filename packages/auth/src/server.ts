import { passkey } from "@better-auth/passkey";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { prisma } from "@zoonk/db";
import {
  getAllowedHosts,
  getAppProtocol,
  getBaseUrl,
  getDevelopmentTrustedOrigins,
} from "@zoonk/utils/origin";
import { getIP } from "better-auth/api";
import {
  admin as adminPlugin,
  bearer,
  oneTimeToken,
  organization,
  username,
} from "better-auth/plugins";
import { type BetterAuthOptions } from "better-auth/types";
import { deleteUserDependenciesBeforeAuthDelete } from "./account-deletion";
import { authDatabase } from "./auth-database";
import { getAuthSecret } from "./auth-secret";
import { markAutomatedTestAccount } from "./automated-test-account";
import {
  AUTH_ADVANCED_OPTIONS,
  AUTH_MEMBERSHIP_LIMIT,
  BETTER_AUTH_BASE_PATH,
  COOKIE_CACHE_MINUTES,
  IS_COOKIE_CACHE_ENABLED,
  SESSION_EXPIRES_IN_DAYS,
} from "./config";
import {
  ensureUserProgressAfterAuthCreate,
  getSignInMethod,
  rejectInvalidName,
  rememberHomeCountryAfterSessionCreate,
  reportSignInAfterSessionCreate,
  reportSignUpAfterAuthCreate,
} from "./db-hooks";
import { createEmailOTPPlugin, replaceEarlierEmailOTPs } from "./email-otp-plugin";
import { validateEmailBeforeOTP } from "./email-signup-policy";
import { guardUserCreation } from "./guests/account-creation-guard";
import { PASSKEY_REGISTRATION_ORIGIN, PASSKEY_RP_ID } from "./passkeys/relying-party";
import { ac, admin, member, owner } from "./permissions";
import { accessGuardsPlugin } from "./plugins/access-guards";
import { appChallengePlugin } from "./plugins/app-challenge";
import { failureReportsPlugin, reportAuthApiError } from "./plugins/failure-reports";
import { guestPlugin } from "./plugins/guest";
import { nextCookiesPlugin } from "./plugins/next-cookies";
import { oAuthPlugins } from "./plugins/oauth";
import { passkeyChangePlugin } from "./plugins/passkey-change";
import { restoreKeyPlugin } from "./plugins/restore-key";
import { sessionHintPlugin } from "./plugins/session-hint";
import { trustedOriginPlugin } from "./plugins/trusted-origin";
import { nameProviderAccount } from "./provider-username";
import { appleProvider } from "./providers/apple";
import { googleProvider } from "./providers/google";
import { grantStoreReviewPlus, reviewIdentifierStorage } from "./store-review";
import { stripePlugin } from "./stripe/plugin";
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH, normalizeUsername } from "./username-rules";
import { isUsernameAllowed } from "./username-validator";

export const baseAuthConfig: Omit<BetterAuthOptions, "rateLimit"> = {
  advanced: AUTH_ADVANCED_OPTIONS,
  appName: "Zoonk",
  basePath: BETTER_AUTH_BASE_PATH,
  baseURL: { allowedHosts: getAllowedHosts(), fallback: getBaseUrl(), protocol: getAppProtocol() },
  database: prismaAdapter(authDatabase, { provider: "postgresql" }),
  databaseHooks: {
    session: {
      create: {
        after: async (session, context) => {
          await prisma.accessRecord.create({
            data: {
              createdAt: session.createdAt,
              id: session.id,
              ipAddress: context?.headers
                ? (getIP(context.headers, {
                    advanced: {
                      ipAddress: {
                        ...context.context.options.advanced?.ipAddress,
                        ipv6Subnet: 128,
                      },
                    },
                  }) ?? session.ipAddress)
                : session.ipAddress,
              userId: session.userId,
            },
          });

          await rememberHomeCountryAfterSessionCreate(session, context);
        },
        before: async (_session, context) => ({ data: { signedInWith: getSignInMethod(context) } }),
      },
    },
    user: {
      create: {
        after: async (user, context) => {
          await ensureUserProgressAfterAuthCreate(user, context);
          await reportSignUpAfterAuthCreate(user, context);
        },
        before: async (user, context) => {
          rejectInvalidName(user.name);
          await guardUserCreation(user, context);
          return nameProviderAccount(user, context);
        },
      },
      update: {
        before: async (user) => {
          rejectInvalidName(user.name);
        },
      },
    },
    verification: {
      create: {
        before: async (verification) => {
          await replaceEarlierEmailOTPs(verification);
        },
      },
    },
  },
  disabledPaths: [
    // Device authorization's own token endpoint would turn a CLI login into a full session.
    "/device/token",
    // Passkeys approve staff changes; signing in with one isn't something Zoonk offers yet.
    "/passkey/generate-authenticate-options",
    "/passkey/verify-authentication",
  ],
  hooks: { before: validateEmailBeforeOTP },
  onAPIError: { onError: reportAuthApiError },
  secret: getAuthSecret(),
  session: {
    additionalFields: {
      signedInWith: { input: false, required: false, returned: false, type: "string" },
    },
    cookieCache: { enabled: IS_COOKIE_CACHE_ENABLED, maxAge: 60 * COOKIE_CACHE_MINUTES },
    expiresIn: 60 * 60 * 24 * SESSION_EXPIRES_IN_DAYS,
  },
  trustedOrigins: ["https://appleid.apple.com", ...getDevelopmentTrustedOrigins()],
  user: { deleteUser: { beforeDelete: deleteUserDependenciesBeforeAuthDelete, enabled: true } },
  // Better Auth would delete every expired code on any sign-in, so a learner back with an expired
  // code would hear it's wrong instead of expired. Expired codes stay until the daily sweep.
  verification: { disableCleanup: true, storeIdentifier: reviewIdentifierStorage() },
};

/**
 * For the instances learners sign in with. Account deletion's reauthorization signs in only to
 * prove who's deleting, and native Apple reports once its whole sign-in has succeeded.
 */
export const signInDatabaseHooks = {
  ...baseAuthConfig.databaseHooks,
  session: {
    create: {
      ...baseAuthConfig.databaseHooks?.session?.create,
      after: async (session, context) => {
        await baseAuthConfig.databaseHooks?.session?.create?.after?.(session, context);
        await markAutomatedTestAccount({ context, userId: session.userId });
        await grantStoreReviewPlus({ context, userId: session.userId });
        await reportSignInAfterSessionCreate(session, context);
      },
    },
  },
} satisfies BetterAuthOptions["databaseHooks"];

export const baseAuthPlugins = [
  failureReportsPlugin(),
  adminPlugin(),
  username({
    displayUsername: false,
    maxUsernameLength: USERNAME_MAX_LENGTH,
    minUsernameLength: USERNAME_MIN_LENGTH,
    usernameNormalization: normalizeUsername,
    usernameValidator: (value) => isUsernameAllowed(value),
    validationOrder: { username: "post-normalization" },
  }),
  organization({
    ac,
    allowUserToCreateOrganization: false,
    membershipLimit: AUTH_MEMBERSHIP_LIMIT,
    roles: { admin, member, owner },
    schema: {
      organization: {
        additionalFields: { kind: { defaultValue: "brand", required: true, type: "string" } },
      },
    },
  }),
] as const;

export const fullPlugins = [
  appChallengePlugin(),
  restoreKeyPlugin(),
  createEmailOTPPlugin({ storeOTP: "encrypted" }),
  oneTimeToken({ storeToken: "hashed" }),
  bearer(),
  passkey({
    authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
    origin: PASSKEY_REGISTRATION_ORIGIN,
    rpID: PASSKEY_RP_ID,
    rpName: "Zoonk",
  }),
  passkeyChangePlugin(),
  ...oAuthPlugins,
  stripePlugin(),
  trustedOriginPlugin(),
  guestPlugin(),
  accessGuardsPlugin(),
  // The session hint pairs with the session cookie every earlier hook may have written, and
  // the Next.js cookies (always last) hand both to Next.js.
  sessionHintPlugin(),
  nextCookiesPlugin(),
] as const;

export const socialProviders = { ...appleProvider, ...googleProvider };
