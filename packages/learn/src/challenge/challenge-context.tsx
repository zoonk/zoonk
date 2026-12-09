"use client";

import { type ChallengeView } from "@zoonk/core/checkpoints/challenge-contract";
import { type StartChallengeResult } from "@zoonk/core/checkpoints/start-challenge";
import { createContext, use } from "react";
import { type HelpLimit } from "../_components/help-limit-notice";
import { type GenerationRun } from "../generation/generation-run";
import { type MockWritingWait } from "../mock/mock-preparing";
import { type ChallengeStartState } from "./use-challenge-start";

/** On `notToday` and `earlierFirst` the host reads the intro again. */
export type ChallengeActions = {
  start: () => Promise<
    | Extract<StartChallengeResult, { status: "earlierFirst" | "needsChoice" }>
    | "failed"
    | "notToday"
    | "plusRequired"
    | "preparing"
    | "started"
    | "writing"
  >;
  /** A scheduled mock being prepared: the run writing its paper. */
  mockWriting: MockWritingWait;
};

export type ChallengeWriting =
  | { kind: "refused"; limit: HelpLimit }
  | { kind: "writing"; run: GenerationRun };

export type ChallengeHrefs = { exit: string; open: string | null };

type ChallengeScreenValue = {
  challenge: ChallengeView;
  hrefs: ChallengeHrefs;
  mockWriting: MockWritingWait;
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
