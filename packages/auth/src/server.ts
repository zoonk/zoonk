import { passkey } from "@better-auth/passkey";
import { db, tables } from "@zoonk/db";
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
  lastLoginMethod,
  oneTimeToken,
  organization,
  username,
} from "better-auth/plugins";
import { type BetterAuthOptions } from "better-auth/types";
import { deleteUserDependenciesBeforeAuthDelete } from "./account-deletion";
import { authDatabase } from "./auth-database";
import { getAuthSecret } from "./auth-secret";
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
  rejectInvalidName,
  rememberHomeCountryAfterSessionCreate,
  reportSignInAfterSessionCreate,
  reportSignUpAfterAuthCreate,
} from "./db-hooks";
import { createEmailOTPPlugin, replaceEarlierEmailOTPs } from "./email-otp-plugin";
import { assertSignUpEmailAllowed, validateEmailBeforeOTP } from "./email-signup-policy";
import { LAST_LOGIN_COOKIE, LAST_LOGIN_SECONDS } from "./last-login";
import { PASSKEY_CHALLENGE_COOKIE } from "./passkeys/passkey-attempt-contract";
import { PASSKEY_LOGIN_ORIGINS, PASSKEY_RP_ID } from "./passkeys/relying-party";
import { accessGuardsPlugin } from "./plugins/access-guards";
import { appChallengePlugin } from "./plugins/app-challenge";
import { failureReportsPlugin, reportAuthApiError } from "./plugins/failure-reports";
import { freshLoginPlugin } from "./plugins/fresh-login";
import { guestPlugin } from "./plugins/guest";
import { nextCookiesPlugin } from "./plugins/next-cookies";
import { oAuthPlugins } from "./plugins/oauth";
import { passkeyAttemptPlugin } from "./plugins/passkey-attempt";
import { confirmedRegistration, passkeyChangePlugin } from "./plugins/passkey-change";
import { pastUsernamesPlugin } from "./plugins/past-usernames";
import { restoreKeyPlugin } from "./plugins/restore-key";
import { sessionHintPlugin } from "./plugins/session-hint";
import { trustedOriginPlugin } from "./plugins/trusted-origin";
import { nameProviderAccount } from "./provider-username";
import { appleProvider } from "./providers/apple";
import { googleProvider } from "./providers/google";
import { reviewIdentifierStorage, setUpStoreReviewLogin } from "./store-review";
import { markStoreRobotAfterAuthCreate } from "./store-robot";
import { stripePlugin } from "./stripe/plugin";
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH, normalizeUsername } from "./username-rules";
import { isUsernameAllowed } from "./username-validator";

export const baseAuthConfig: Omit<BetterAuthOptions, "rateLimit"> = {
  advanced: AUTH_ADVANCED_OPTIONS,
  appName: "Zoonk",
  basePath: BETTER_AUTH_BASE_PATH,
  baseURL: { allowedHosts: getAllowedHosts(), fallback: getBaseUrl(), protocol: getAppProtocol() },
  database: authDatabase,
  databaseHooks: {
    session: {
      create: {
        after: async (session, context) => {
          await db
            .insert(tables.accessRecords)
            .values({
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
            });

          await rememberHomeCountryAfterSessionCreate(session, context);
        },
      },
    },
    user: {
      create: {
        after: async (user, context) => {
          await ensureUserProgressAfterAuthCreate(user, context);
          await markStoreRobotAfterAuthCreate(user, context);
          await reportSignUpAfterAuthCreate(user, context);
        },
        before: async (user, context) => {
          rejectInvalidName(user.name);
          await assertSignUpEmailAllowed(user.email);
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
    // It names every session's token, so one session could act as another.
    "/list-sessions",
    // It asks for no confirmation; `/passkey-change/delete` does.
    "/passkey/delete-passkey",
  ],
  hooks: { before: validateEmailBeforeOTP },
  onAPIError: { onError: reportAuthApiError },
  secret: getAuthSecret(),
  session: {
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
      after: async (session, context) => {
        await baseAuthConfig.databaseHooks?.session?.create?.after?.(session, context);
        await setUpStoreReviewLogin({ context, userId: session.userId });
        await reportSignInAfterSessionCreate(session, context);
      },
    },
  },
} satisfies BetterAuthOptions["databaseHooks"];

export const baseAuthPlugins = [
  failureReportsPlugin(),
  freshLoginPlugin(),
  adminPlugin(),
  pastUsernamesPlugin(),
  username({
    displayUsername: false,
    maxUsernameLength: USERNAME_MAX_LENGTH,
    minUsernameLength: USERNAME_MIN_LENGTH,
    usernameNormalization: normalizeUsername,
    usernameValidator: (value) => isUsernameAllowed(value),
    validationOrder: { username: "post-normalization" },
  }),
  organization({
    allowUserToCreateOrganization: false,
    membershipLimit: AUTH_MEMBERSHIP_LIMIT,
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
    advanced: { webAuthnChallengeCookie: PASSKEY_CHALLENGE_COOKIE },
    // The login page asks for no email first, so the device has to know whose passkey it is.
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
    origin: PASSKEY_LOGIN_ORIGINS,
    registration: confirmedRegistration,
    rpID: PASSKEY_RP_ID,
    rpName: "Zoonk",
  }),
  passkeyAttemptPlugin(),
  passkeyChangePlugin(),
  lastLoginMethod({ cookieName: LAST_LOGIN_COOKIE, maxAge: LAST_LOGIN_SECONDS }),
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
