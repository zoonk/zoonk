import { MY_COMPANY_PATH, NEW_COMPANY_PATH } from "@/lib/company-paths";
import { START_PATH } from "@/lib/site-paths";
import { inEveryLanguage } from "@zoonk/utils/robots";
import { TEAMS_URL } from "@zoonk/utils/url";
import { type MetadataRoute } from "next";

/**
 * Drawn on every visit and `noindex`, and the public pages lead to hundreds of them: one `/start?need=…`
 * for each thing a team can try, in each language. `/start` alone stays open.
 */
const ASKS_A_SERVER = [
  `${START_PATH}?`,
  `${START_PATH}/`,
  NEW_COMPANY_PATH,
  "/login",
  // `/c` alone would close `/courses` too.
  `${MY_COMPANY_PATH}$`,
  `${MY_COMPANY_PATH}/`,
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { disallow: ASKS_A_SERVER.flatMap((path) => inEveryLanguage(path)), userAgent: "*" },
    sitemap: `${TEAMS_URL}/sitemap.xml`,
  };
}
