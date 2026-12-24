"use client";

import { LAST_COMPANY_COOKIE } from "@/lib/company-paths";
import { setCookie } from "@zoonk/utils/cookies";
import { useEffect } from "react";

const YEAR_SECONDS = 31_536_000;

/** The company somebody has on screen is the one `/` opens next time. */
export function RememberCompany({ address }: { address: string }) {
  useEffect(() => {
    void setCookie(LAST_COMPANY_COOKIE, address, { maxAge: YEAR_SECONDS });
  }, [address]);

  return null;
}
