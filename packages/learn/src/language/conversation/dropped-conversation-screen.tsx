"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { type ComponentProps } from "react";
import { type CallLimit, useLiveLimit } from "../../_components/help-limit-notice";
import { type DroppedCall } from "../../live-call/dropped-call";
import { DroppedCallScreen } from "../../live-call/dropped-call-screen";
import { CallLimitReason, useCallLimitTitle } from "./call-limit-message";
import { CallGate, useCallGateTitle } from "./challenge-call-gate";

const REACHED: CallLimit = { period: "day", tier: "plus" };

function useRefusal({
  kind,
  limit,
  reason,
}: {
  kind: LanguageConversationView["kind"];
  limit: CallLimit;
  reason: DroppedCall["reason"];
}): ComponentProps<typeof DroppedCallScreen>["refusal"] {
  const limitTitle = useCallLimitTitle(limit);
  const gateTitle = useCallGateTitle(kind);

  if (reason === "limit") {
    return { body: <CallLimitReason limit={limit} untitled />, title: limitTitle };
  }

  return reason === "plusRequired"
    ? { body: <CallGate form="untitled" kind={kind} />, title: gateTitle }
    : null;
}

/** Once the limit's day comes, a dropped call can be called again. */
export function DroppedConversationScreen({
  dropped,
  kind,
  limit,
  ...props
}: Omit<ComponentProps<typeof DroppedCallScreen>, "refusal"> & {
  kind: LanguageConversationView["kind"];
  limit: CallLimit | null;
}) {
  const opened = useLiveLimit(limit) === null && limit !== null;
  const retry = dropped.reason === "limit" && opened ? "callAgain" : dropped.retry;
  const refusal = useRefusal({ kind, limit: limit ?? REACHED, reason: dropped.reason });

  return <DroppedCallScreen {...props} dropped={{ ...dropped, retry }} refusal={refusal} />;
}
