"use client";

import { type CheckpointView } from "@zoonk/core/checkpoints/checkpoint-contract";
import { createContext, use } from "react";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type CheckpointDuel } from "./use-checkpoint-duel";

export type CheckpointHrefs = {
  challenge: (planItemId: string) => string;
  continue: string;
  exit: string;
};

type CheckpointScreenValue = {
  buddy?: LearnBuddy | null;
  checkpoint: CheckpointView;
  duel: CheckpointDuel;
  hrefs: CheckpointHrefs;
  soundsEnabled: boolean;
};

export const CheckpointContext = createContext<CheckpointScreenValue | null>(null);

export function useCheckpointScreen(): CheckpointScreenValue {
  const value = use(CheckpointContext);

  if (!value) {
    throw new Error("Checkpoint parts must be used within a CheckpointScreen");
  }

  return value;
}
