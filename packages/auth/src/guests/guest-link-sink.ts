import { type TransactionClient } from "@zoonk/db";

declare global {
  /** Next.js bundles instrumentation and routes separately, so a module variable set in `register()` isn't the one routes read. */
  var zoonkGuestLinkSink: ((tx: TransactionClient, userId: string) => Promise<void>) | undefined;
}

/** Core's onboarding missions depend on this package, so a link can't settle them itself. */
export function registerGuestLinkSink(sink: NonNullable<typeof globalThis.zoonkGuestLinkSink>) {
  globalThis.zoonkGuestLinkSink = sink;
}

/** Runs in the link's transaction, once the guest's rows belong to the account. */
export async function handleGuestLink(tx: TransactionClient, userId: string) {
  await globalThis.zoonkGuestLinkSink?.(tx, userId);
}
