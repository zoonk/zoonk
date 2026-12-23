"use client";

import { useExtracted } from "next-intl";
import { useGateTitle } from "../../_components/gate-title";
import { StatusRegion } from "../../_components/status-region";
import { GateWords, SubscribeGate } from "../../_components/subscribe-gate";

function useChallengeCallGateTitle(): string {
  const t = useExtracted();
  const gateTitle = useGateTitle();
  return gateTitle(t("This call needs a subscription"));
}

function ChallengeCallGateLine() {
  const t = useExtracted();
  return t("Your plan goes on without it.");
}

/**
 * `words` is for a screen whose bar holds "Subscribe"; in place, the gate brings its own.
 * `untitled` is in place on a screen whose title already says the call needs a subscription.
 */
export function ChallengeCallGate({
  className,
  form,
}: {
  className?: string;
  form: "inPlace" | "untitled" | "words";
}) {
  const title = useChallengeCallGateTitle();
  const line = <ChallengeCallGateLine />;

  return form === "words" ? (
    <GateWords line={line} title={title} />
  ) : (
    <SubscribeGate className={className} title={form === "untitled" ? undefined : title}>
      {line}
    </SubscribeGate>
  );
}

type Kind = "practice" | "checkpoint" | "personal" | "examSpeaking" | "speakingMock";
export function useCallGateTitle(kind: Kind) {
  const t = useExtracted();
  const gateTitle = useGateTitle();
  const challenge = useChallengeCallGateTitle();

  if (kind === "practice" || kind === "personal") {
    return gateTitle(t("Longer calls need a subscription"));
  }

  return kind === "checkpoint" ? challenge : gateTitle(t("Speaking practice needs a subscription"));
}

export function CallGateNote({ id, kind, locked }: { id?: string; kind: Kind; locked: boolean }) {
  return (
    <StatusRegion className="empty:not-sr-only" id={id}>
      {locked && <CallGate form="words" kind={kind} />}
    </StatusRegion>
  );
}

export function CallGate({ form, kind }: { form: "words" | "untitled"; kind: Kind }) {
  const title = useCallGateTitle(kind);

  if (kind === "checkpoint") {
    return <ChallengeCallGate form={form} />;
  }

  return form === "words" ? <GateWords title={title} /> : <SubscribeGate />;
}
