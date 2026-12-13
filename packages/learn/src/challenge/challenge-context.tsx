"use client";

import { type ChallengeView } from "@zoonk/core/checkpoints/challenge-contract";
import { createContext, use } from "react";
import { type HelpLimit } from "../_components/help-limit-notice";
import { type GenerationRun } from "../generation/generation-run";
import { type ChallengeStartState } from "./use-challenge-start";

/** On `notToday` the host reads the intro again. */
export type ChallengeActions = {
  start: () => Promise<"failed" | "notToday" | "plusRequired" | "started" | "writing">;
};

export type ChallengeWriting =
  | { kind: "refused"; limit: HelpLimit }
  | { kind: "writing"; run: GenerationRun };

export type ChallengeHrefs = { exit: string; open: string | null };

type ChallengeScreenValue = {
  challenge: ChallengeView;
  hrefs: ChallengeHrefs;
  start: ChallengeStartState;
  writing: ChallengeWriting | null;
};

const ChallengeContext = createContext<ChallengeScreenValue | null>(null);

export function ChallengeProvider({
  children,
  value,
}: {
  children: React.ReactNode;
  value: ChallengeScreenValue;
}) {
  return <ChallengeContext value={value}>{children}</ChallengeContext>;
}

export function useChallengeScreen(): ChallengeScreenValue {
  const value = use(ChallengeContext);

  if (!value) {
    throw new Error("Challenge parts must be used within a ChallengeScreen");
  }

  return value;
}
