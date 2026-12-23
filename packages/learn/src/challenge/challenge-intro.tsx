"use client";

import { type ChallengeCall } from "@zoonk/core/checkpoints/challenge-contract";
import { CallIntro, WonCallIntro } from "./challenge-call-intro";
import { useChallengeScreen } from "./challenge-context";

export function ChallengeIntro({ call }: { call: ChallengeCall }) {
  const { challenge } = useChallengeScreen();
  return challenge.status === "done" ? <WonCallIntro /> : <CallIntro call={call} />;
}
