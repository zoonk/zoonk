import { endLiveCall } from "@zoonk/core/language/conversations/end-live-call";

/** Whether the call is over; false while an app still holds it. */
export async function endLiveCallStep({ connectionId }: { connectionId: string }) {
  "use step";

  const { status } = await endLiveCall({ connectionId, reason: "deadline" });
  return status !== "held";
}
