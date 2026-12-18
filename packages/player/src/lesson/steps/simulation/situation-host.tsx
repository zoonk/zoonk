"use client";

import { type SituationChoice } from "@zoonk/core/library/steps/contract/simulation-content";
import { type SituationWorld, worldValueMap } from "@zoonk/core/situations/contract";
import { createContext, use, useMemo, useRef } from "react";
import { type SituationAdapters } from "../../lesson-player-types";

export type RuleDraft = { action: string; skip: boolean; trigger: string; value: number };

type SituationHost = {
  adapters: SituationAdapters | null;
  /** Each screen's last kept choices in this goal, by step id. */
  saved: Readonly<Record<string, SituationChoice[] | undefined>>;
  /** The rule being built on a screen, read when the learner leaves it. */
  ruleDraft: (stepId: string) => RuleDraft | null;
  setRuleDraft: (stepId: string, draft: RuleDraft) => void;
  worlds: readonly SituationWorld[];
};

const SituationHostContext = createContext<SituationHost | null>(null);

const NO_HOST: SituationHost = {
  adapters: null,
  ruleDraft: () => null,
  saved: {},
  setRuleDraft: () => null,
  worlds: [],
};

/**
 * Where a lesson's situations keep what the learner does: their runs and rules in their world, and
 * each screen's last inputs. Without it, situations play the same and keep nothing.
 */
export function SituationHostProvider({
  adapters,
  children,
  saved,
  worlds,
}: {
  adapters: SituationAdapters | null;
  children: React.ReactNode;
  saved: Readonly<Record<string, SituationChoice[] | undefined>>;
  worlds: readonly SituationWorld[];
}) {
  const rules = useRef<Record<string, RuleDraft | undefined>>({});

  const value = useMemo(
    () => ({
      adapters,
      ruleDraft: (stepId: string) => rules.current[stepId] ?? null,
      saved,
      setRuleDraft: (stepId: string, draft: RuleDraft) => {
        rules.current[stepId] = draft;
      },
      worlds,
    }),
    [adapters, saved, worlds],
  );

  return <SituationHostContext value={value}>{children}</SituationHostContext>;
}

export function useSituationHost(): SituationHost {
  return use(SituationHostContext) ?? NO_HOST;
}

export function useWorldValues(worldId: string | undefined): Record<string, number> | undefined {
  const { worlds } = useSituationHost();
  const world = worlds.find((item) => item.worldId === worldId);
  return world ? worldValueMap(world) : undefined;
}
