import { type TransactionClient } from "@zoonk/db";

/** The account the guest linked to, and the goals the guest brought to it. */
export type GuestLink = { goalIds: string[]; userId: string };

declare global {
  /** Next.js bundles instrumentation and routes separately, so a module variable set in `register()` isn't the one routes read. */
  var zoonkGuestLinkSink:
    | ((tx: TransactionClient, link: GuestLink) => Promise<boolean>)
    | undefined;
}

/** Core (onboarding missions, the next lessons) depends on this package, so a link can't do that work itself. */
export function registerGuestLinkSink(sink: NonNullable<typeof globalThis.zoonkGuestLinkSink>) {
  globalThis.zoonkGuestLinkSink = sink;
}

/** Runs in the link's transaction, once the guest's rows belong to the account. Returns whether the account now owes work. */
export async function handleGuestLink(tx: TransactionClient, link: GuestLink): Promise<boolean> {
  return (await globalThis.zoonkGuestLinkSink?.(tx, link)) ?? false;
}
