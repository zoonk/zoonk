"use client";

import { carriedContext } from "@zoonk/core/library/simulations/situation-carry";
import {
  type Situation,
  type SituationChoice,
} from "@zoonk/core/library/steps/contract/simulation-content";
import { type SituationWorld, lessonStart } from "@zoonk/core/situations/contract";
import { createContext, use, useRef, useState } from "react";
import { type SituationContexts } from "../../lesson-player-state";
import { type PlayableLibraryStep, type SituationAdapters } from "../../lesson-player-types";
import { isSimulationStep } from "./simulation-progress";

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

/** Only a situation set in a world, with somewhere to save, keeps a run or a rule. */
export function canKeep(host: SituationHost, situation: Situation): boolean {
  return host.adapters !== null && situation.world !== undefined;
}

/** The world as this lesson last left it: what it kept, else what the page loaded. */
export function currentWorld(
  host: SituationHost,
  situation: Situation,
): SituationWorld | undefined {
  const id = situation.world?.id;

  return (
    host.kept.find((item) => item.world.worldId === id)?.world ??
    host.worlds.find((item) => item.worldId === id)
  );
}

type RuleSlot = Situation["ruleSlots"][number];

function savedDraft(world: SituationWorld | undefined, slot: RuleSlot): RuleDraft | null {
  const saved = world?.rules.find((rule) => rule.slot === slot.id);
  const action = slot.actions.find((item) => item.id === saved?.action);
  const trigger = slot.triggers.find((item) => item.id === saved?.trigger);

  if (!saved || !action || !trigger) {
    return null;
  }

  const fits = saved.value >= action.input.min && saved.value <= action.input.max;
  return fits ? { action: action.id, skip: false, trigger: trigger.id, value: saved.value } : null;
}

/** The learner's edits, else the rule they saved for this slot, else its first chips at their start. */
export function ruleDraftFor(
  host: SituationHost,
  step: { content: { situation: Situation }; id: string },
  slot: RuleSlot | undefined,
): RuleDraft {
  const world = currentWorld(host, step.content.situation);

  return (
    host.ruleDraft(step.id) ??
    (slot && savedDraft(world, slot)) ?? {
      action: slot?.actions[0]?.id ?? "",
      skip: false,
      trigger: slot?.triggers[0]?.id ?? "",
      value: slot?.actions[0]?.input.start ?? 0,
    }
  );
}

/** What each of the lesson's situations starts from in the learner's world, as the page loaded it. */
export function situationContextsFor(
  host: SituationHost,
  lesson: { id: string; steps: readonly PlayableLibraryStep[] },
): SituationContexts {
  return Object.fromEntries(
    lesson.steps.filter(isSimulationStep).map(({ content: { situation } }) => {
      const world = host.worlds.find((item) => item.worldId === situation.world?.id);
      return [situation.id, carriedContext(situation, lessonStart(world, lesson.id))];
    }),
  );
}
