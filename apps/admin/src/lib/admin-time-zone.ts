import "server-only";
import { IP_TIME_ZONE_HEADER, TIME_ZONE_COOKIE, pickTimeZone } from "@zoonk/utils/time-zone";
import { cookies, headers } from "next/headers";
import { cache } from "react";

/** IANA flips the sign: `Etc/GMT+3` is three hours behind UTC, Brasília's time. */
const GMT_MINUS_3 = "Etc/GMT+3";

/** The zone staff read days and times in, so "today" ends at their midnight. */
export const getAdminTimeZone = cache(async (): Promise<string> => {
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);

  return pickTimeZone({
    cookie: cookieStore.get(TIME_ZONE_COOKIE)?.value,
    fallback: GMT_MINUS_3,
    header: headerList.get(IP_TIME_ZONE_HEADER),
  });
});
