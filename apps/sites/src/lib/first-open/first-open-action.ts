"use server";

import { recordFirstOpen } from "@zoonk/core/brands/pages/first-open";
import { cookies } from "next/headers";
import { FIRST_OPEN_COOKIE } from "./first-open-cookie";

export async function firstOpenAction(): Promise<void> {
  const jar = await cookies();

  if (jar.has(FIRST_OPEN_COOKIE)) {
    await recordFirstOpen();
  }
}
