import { type LiveCallPurpose } from "@zoonk/ai/tasks/live-calls/live-call-purpose";
import { type LiveCallConnection } from "@zoonk/db";

const PURPOSES = { conversation: "language", practice: "practice" } as const satisfies Record<
  LiveCallConnection["purpose"],
  LiveCallPurpose
>;

/** What a saved connection's call is for. */
export function getConnectionPurpose({
  purpose,
}: Pick<LiveCallConnection, "purpose">): LiveCallPurpose {
  return PURPOSES[purpose];
}

export function toSavedPurpose(purpose: LiveCallPurpose): LiveCallConnection["purpose"] {
  return purpose === "language" ? "conversation" : purpose;
}
