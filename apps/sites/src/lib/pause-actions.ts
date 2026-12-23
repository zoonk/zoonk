"use server";

import { getCompanyPause } from "@zoonk/core/brands/billing/get-company-pause";
import { cookies } from "next/headers";
import { PAUSE_COOKIE, toPauseKey } from "./company-pause";

/** They read that the company's lessons wait, so their day opens and says nothing more this month. */
export async function readPauseAction(): Promise<void> {
  const [pause, jar] = await Promise.all([getCompanyPause(), cookies()]);

  if (pause) {
    jar.set(PAUSE_COOKIE, toPauseKey(pause), {
      expires: pause.backAt,
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      secure: true,
    });
  }
}
