import { type TransactionClient } from "@zoonk/db";

type Leave = (tx: TransactionClient, userId: string) => Promise<void>;

declare global {
  /** Next.js bundles instrumentation and routes separately, so a module variable set in `register()` isn't the one routes read. */
  var zoonkCompanyLeaver: Leave | undefined;
}

/** Core knows companies and depends on this package, so an account's deletion can't call it itself. */
export function registerCompanyLeaver(leave: Leave): void {
  globalThis.zoonkCompanyLeaver = leave;
}

export function getCompanyLeaver(): Leave | undefined {
  return globalThis.zoonkCompanyLeaver;
}
