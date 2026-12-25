import { getAllowedHosts, getAppProtocol, getBaseUrl } from "@zoonk/utils/origin";
import { type BetterAuthOptions } from "better-auth/types";
import { authDatabase } from "./auth-database";
import { getAuthSecret } from "./auth-secret";
import {
  AUTH_ADVANCED_OPTIONS,
  BETTER_AUTH_BASE_PATH,
  COOKIE_CACHE_MINUTES,
  IS_COOKIE_CACHE_ENABLED,
  SESSION_EXPIRES_IN_DAYS,
} from "./config";
import { reportAuthApiError } from "./plugins/failure-reports";

/** What decides which sessions are valid, for the instance that signs people in and the one that reads them. */
export const sessionOptions = {
  advanced: AUTH_ADVANCED_OPTIONS,
  appName: "Zoonk",
  basePath: BETTER_AUTH_BASE_PATH,
  baseURL: { allowedHosts: getAllowedHosts(), fallback: getBaseUrl(), protocol: getAppProtocol() },
  database: authDatabase,
  onAPIError: { onError: reportAuthApiError },
  secret: getAuthSecret(),
  session: {
    additionalFields: {
      signedInWith: { input: false, required: false, returned: false, type: "string" },
    },
    cookieCache: { enabled: IS_COOKIE_CACHE_ENABLED, maxAge: 60 * COOKIE_CACHE_MINUTES },
    expiresIn: 60 * 60 * 24 * SESSION_EXPIRES_IN_DAYS,
  },
} satisfies BetterAuthOptions;
