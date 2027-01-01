"use client";

import { type ReactNode } from "react";
import { CallAnnouncer } from "./call-control";
import { CallEndedStatus } from "./call-problem";
import { type LiveCall } from "./use-live-call";

export type CallEnding = { onRetry: () => void; state: "failed" | "saving" };

/** Under a call: what to do in it, and how it ended once it has. A screen reader hears both. */
export function CallFoot({
  call,
  children,
  ending,
  name,
  saving,
}: {
  call: LiveCall;
  children: ReactNode;
  ending: CallEnding | null;
  name: string;
  saving: ReactNode;
}) {
  return (
    <>
      <CallAnnouncer call={call} ended={ending?.state === "saving"} name={name} saving={saving} />
      {ending ? (
        <CallEndedStatus onRetry={ending.onRetry} saving={saving} state={ending.state} />
      ) : (
        children
      )}
    </>
  );
}
