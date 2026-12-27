import { AUTH_LOGIN_USAGE_DATA_PARAM } from "@zoonk/utils/origin";
import {
  USAGE_DATA_COOKIE,
  USAGE_DATA_COOKIE_MAX_AGE,
  formatUsageDataCookie,
} from "@zoonk/utils/usage-data";

/** One sign-in. Turning sharing off in the main app can't reach this cookie, so a "yes" runs out. */
const SHARING_MAX_AGE_SECONDS = 900;

const MAX_AGES = {
  [formatUsageDataCookie(false)]: USAGE_DATA_COOKIE_MAX_AGE,
  [formatUsageDataCookie(true)]: SHARING_MAX_AGE_SECONDS,
};

/**
 * Keeps what the main app decided about usage data, passed in the address, before the learner can
 * sign up or sign in here, where the main app's cookie never arrives. `AuthAnalytics` reads it too.
 * No decision clears it, so a default from an earlier visit never stands in for consent Main now
 * needs. A script, not a `next.config` header: on Vercel a response keeps only one header rule's
 * `Set-Cookie`, and the locale's already takes it.
 */
export const USAGE_DATA_SCRIPT = `(function(){var v=new URLSearchParams(location.search).get(${JSON.stringify(AUTH_LOGIN_USAGE_DATA_PARAM)});var a=new Map(Object.entries(${JSON.stringify(MAX_AGES)})).get(v)||0;document.cookie=${JSON.stringify(USAGE_DATA_COOKIE)}+"="+(a?v:"")+"; path=/; max-age="+a+"; samesite=lax"})()`;
