import { type TransactionClient } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";

export type SubscriptionChange = {
  change: "canceled" | "started";
  plan: string;
  referenceId: string;
};
type PlusSink = (tx: TransactionClient, userId: string) => Promise<void>;
type SubscriptionChangeSink = (event: SubscriptionChange) => Promise<void>;

declare global {
  /** Next.js bundles instrumentation and routes separately, so a module variable set in `register()` isn't the one routes read. */
  var zoonkPlusEndSink: PlusSink | undefined;
  var zoonkPlusGrantSink: PlusSink | undefined;
  var zoonkSubscriptionChangeSink: SubscriptionChangeSink | undefined;
}

/** Core's analytics depend on this package, so it can't call them itself. */
export function registerSubscriptionChangeSink(sink: SubscriptionChangeSink): void {
  globalThis.zoonkSubscriptionChangeSink = sink;
}

/** Analytics never fails a webhook. */
export async function reportSubscriptionChange(event: SubscriptionChange): Promise<void> {
  const sink = globalThis.zoonkSubscriptionChangeSink;

  if (!sink) {
    return;
  }

  await safeAsync(() => sink(event));
}

export function registerPlusEndSink(sink: PlusSink) {
  globalThis.zoonkPlusEndSink = sink;
}

export async function handlePlusEnd(tx: TransactionClient, userId: string) {
  await globalThis.zoonkPlusEndSink?.(tx, userId);
}

export function registerPlusGrantSink(sink: PlusSink) {
  globalThis.zoonkPlusGrantSink = sink;
}

export async function handlePlusGrant(tx: TransactionClient, userId: string) {
  await globalThis.zoonkPlusGrantSink?.(tx, userId);
}
