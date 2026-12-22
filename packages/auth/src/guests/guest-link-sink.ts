import { type TransactionClient } from "@zoonk/db";

/** The account the guest linked to, and the goals the guest brought to it. */
export type GuestLink = { goalIds: string[]; userId: string };

type GuestLinkSink = (tx: TransactionClient, link: GuestLink) => Promise<boolean>;

declare global {
  /** Next.js bundles instrumentation and routes separately, so a module variable set in `register()` isn't the one routes read. */
  var zoonkGuestLinkSink: (() => Promise<GuestLinkSink>) | undefined;
}

/** Core (onboarding missions, the next lessons) depends on this package, so a link can't do that work itself. */
export function registerGuestLinkSink(load: NonNullable<typeof globalThis.zoonkGuestLinkSink>) {
  globalThis.zoonkGuestLinkSink = load;
}

/**
 * Loaded before the link's transaction opens, so a cold server's loading never counts against its
 * time. The sink runs in it, once the guest's rows belong to the account, and answers whether the
 * account now owes work.
 */
export async function loadGuestLinkSink(): Promise<GuestLinkSink> {
  const sink = await globalThis.zoonkGuestLinkSink?.();
  return sink ?? (() => Promise.resolve(false));
}
