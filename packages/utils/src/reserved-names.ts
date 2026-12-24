import { authAndSecurity } from "./_reserved-names/auth-and-security";
import { commercial } from "./_reserved-names/commercial";
import { infrastructure } from "./_reserved-names/infrastructure";
import { websiteSections } from "./_reserved-names/website-sections";
import { httpStatusCodes, zoonkSpecific } from "./_reserved-names/zoonk-specific";
import { ZOONK_HOSTS } from "./zoonk-hosts";

/** Words nobody can name themselves: not a learner's username, and not a company's address. */
export const RESERVED_NAMES: ReadonlySet<string> = new Set([
  ...infrastructure,
  ...authAndSecurity,
  ...commercial,
  ...websiteSections,
  ...httpStatusCodes,
  ...zoonkSpecific,
  ...ZOONK_HOSTS,
]);
