import "server-only";
import { queryRows, sql } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { headers } from "next/headers";
import { findLiveSite } from "../sites/get-site";
import { requestSiteHost } from "../sites/request";
import { startPages } from "./start-pages";

/** Long enough for a page being written now to finish. */
const LOST_AFTER = 30 * MS_PER_MINUTE;
/** A language whose page keeps failing is tried once a day for this long after it was turned on. */
const LANGUAGE_TRIES = 3 * MS_PER_DAY;

/**
 * For the screen that waits for a page being made: starts its writing again when the first start
 * was lost. While a run is on it, asking again changes nothing.
 */
export async function resumeBrandPage(): Promise<void> {
  const request = await headers();
  const host = requestSiteHost(request);
  const site = host ? await findLiveSite(host, request) : null;

  if (site?.state === "reading") {
    await startPages([
      { language: site.languages[0] ?? "en", organizationId: site.organizationId },
    ]);
  }
}

/** Internal workflow bridge for the daily sweep: pages whose writing never started or was cut off. */
export async function listOwedBrandPages(now = new Date()) {
  const lostBefore = new Date(now.getTime() - LOST_AFTER);
  const turnedOnAfter = new Date(now.getTime() - LANGUAGE_TRIES);

  const owed = await queryRows(
    sql`
    SELECT site.organization_id AS "organizationId", enabled.language
    FROM brand_sites site
    CROSS JOIN LATERAL unnest(site.languages) WITH ORDINALITY AS enabled(language, place)
    WHERE site.removed_at IS NULL
      AND site.updated_at < ${lostBefore}
      AND (
        (site.state = 'reading' AND enabled.place = 1)
        OR (
          site.state = 'ready'
          AND site.claimed_at IS NOT NULL
          AND site.updated_at > ${turnedOnAfter}
          AND NOT EXISTS (
            SELECT 1 FROM brand_pages page
            WHERE page.organization_id = site.organization_id AND page.language = enabled.language
          )
        )
      )
  `,
    { language: "pg/text@1", organizationId: "pg/text@1" },
  );

  return owed.filter((job): job is { language: SupportedLocale; organizationId: string } =>
    isValidLocale(job.language),
  );
}
