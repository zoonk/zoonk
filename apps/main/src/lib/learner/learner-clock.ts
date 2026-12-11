import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { type LearnerClockSnapshot } from "@zoonk/learn/_utils/learner-clock";
import { IP_TIME_ZONE_HEADER, TIME_ZONE_COOKIE, pickTimeZone } from "@zoonk/utils/time-zone";
import { cookies, headers } from "next/headers";
import { cache } from "react";

/**
 * One snapshot per request, so every date the server draws counts from the same zone and moment.
 * Not behind `navigation()`, as the learner summary is: a Server Action's re-render never resolved
 * it, and its response hung with the snapshot still pending.
 */
export const getLearnerClock = cache(async (): Promise<LearnerClockSnapshot> => {
  const [cookieStore, headerList, now] = await Promise.all([
    cookies(),
    headers(),
    getRequestInstant(),
  ]);

  const timeZone = pickTimeZone({
    cookie: cookieStore.get(TIME_ZONE_COOKIE)?.value,
    fallback: "UTC",
    header: headerList.get(IP_TIME_ZONE_HEADER),
  });

  return { now: now.getTime(), timeZone };
});
