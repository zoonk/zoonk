"use client";

import { carriedContext } from "@zoonk/core/library/simulations/situation-carry";
import {
  type Situation,
  type SituationChoice,
} from "@zoonk/core/library/steps/contract/simulation-content";
import { type SituationWorld, lessonStart } from "@zoonk/core/situations/contract";
import { createContext, use, useRef, useState } from "react";
import { useLessonPlayerConfig } from "../../lesson-player-context";
import { type SituationAdapters } from "../../lesson-player-types";

export type RuleDraft = { action: string; skip: boolean; trigger: string; value: number };

type KeptWorld = { href: string; world: SituationWorld };

type SituationHost = {
  adapters: SituationAdapters | null;
  /** The worlds this lesson kept a run or a rule in, so its end can open them. */
  kept: readonly KeptWorld[];
  keptIn: (world: SituationWorld) => void;
  /** Read when the learner leaves the rule screen, by step id. */
  ruleDraft: (stepId: string) => RuleDraft | null;
  saved: Readonly<Record<string, SituationChoice[] | undefined>>;
  setRuleDraft: (stepId: string, draft: RuleDraft) => void;
  worlds: readonly SituationWorld[];
};

const SituationHostContext = createContext<SituationHost | null>(null);

const NO_HOST: SituationHost = {
  adapters: null,
  kept: [],
  keptIn: () => null,
  ruleDraft: () => null,
  saved: {},
  setRuleDraft: () => null,
  worlds: [],
};

/** Without a host, situations play the same and keep nothing. */
export function SituationHostProvider({
  adapters,
  children,
  saved,
  worldHref,
  worlds,
}: {
  adapters: SituationAdapters | null;
  children: React.ReactNode;
  saved: Readonly<Record<string, SituationChoice[] | undefined>>;
  worldHref: (worldId: string) => string;
  worlds: readonly SituationWorld[];
}) {
  const rules = useRef<Record<string, RuleDraft | undefined>>({});
  const [kept, setKept] = useState<KeptWorld[]>([]);

  const keptIn = (world: SituationWorld) =>
    setKept((current) => [
      ...current.filter((item) => item.world.worldId !== world.worldId),
      { href: worldHref(world.worldId), world },
    ]);

  return (
    <SituationHostContext
      value={{
        adapters,
        kept,
        keptIn,
        ruleDraft: (stepId) => rules.current[stepId] ?? null,
        saved,
        setRuleDraft: (stepId, draft) => {
          rules.current[stepId] = draft;
        },
        worlds,
      }}
    >
      {children}
    </SituationHostContext>
  );
}

export function useSituationHost(): SituationHost {
  return use(SituationHostContext) ?? NO_HOST;
}

export function useCarried(situation: Situation) {
  const { worlds } = useSituationHost();
  const { lesson } = useLessonPlayerConfig();
  const world = worlds.find((item) => item.worldId === situation.world?.id);
  return carriedContext(situation, lessonStart(world, lesson.id));
}
