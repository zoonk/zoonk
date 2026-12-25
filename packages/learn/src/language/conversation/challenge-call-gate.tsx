"use client";

import { useExtracted } from "next-intl";
import { useGateTitle } from "../../_components/gate-title";
import { StatusRegion } from "../../_components/status-region";
import { GateWords, SubscribeGate } from "../../_components/subscribe-gate";

type Kind = "practice" | "checkpoint" | "personal" | "examSpeaking" | "speakingMock";
export function useCallGateTitle(kind: Kind) {
  const t = useExtracted();
  const gateTitle = useGateTitle();

  if (kind === "practice" || kind === "personal") {
    return gateTitle(t("Longer calls need a subscription"));
  }

  return kind === "checkpoint"
    ? gateTitle(t("This call needs a subscription"))
    : gateTitle(t("Speaking practice needs a subscription"));
}

export function CallGateNote({ id, kind, locked }: { id?: string; kind: Kind; locked: boolean }) {
  return (
    <StatusRegion className="empty:not-sr-only" id={id}>
      {locked && <CallGate form="words" kind={kind} />}
    </StatusRegion>
  );
}

/** `words` is for a screen whose bar holds "Subscribe"; `untitled`, for one whose title says it. */
export function CallGate({ form, kind }: { form: "words" | "untitled"; kind: Kind }) {
  const t = useExtracted();
  const title = useCallGateTitle(kind);
  const line = kind === "checkpoint" ? t("Your plan goes on without it.") : undefined;

  return form === "words" ? (
    <GateWords line={line} title={title} />
  ) : (
    <SubscribeGate>{line}</SubscribeGate>
  );
}
