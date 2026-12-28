import "server-only";
import { isAutomatedTestRequest } from "@zoonk/utils/automated-test";
import { safeAsync } from "@zoonk/utils/error";
import { headers } from "next/headers";

/** Whether a store's robot or a release build on a simulator or emulator sent the request being answered. */
export async function isAutomatedTestCall(): Promise<boolean> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- Outside a request there are no headers, so no test device sent it.
  const { data: requestHeaders } = await safeAsync(() => headers());
  return isAutomatedTestRequest(requestHeaders);
}
