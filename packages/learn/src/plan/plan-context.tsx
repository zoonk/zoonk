"use client";

import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { type PathLearnerOperation } from "@zoonk/core/plans/path-plan-contract";
import { type PathBasesAdvice } from "@zoonk/core/plans/plan-bases-advice-contract";
import { type PlanChangeAnswer } from "@zoonk/core/plans/plan-decision-contract";
import { type PathChangeView, type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { type ToolChoice, type ToolSystem } from "@zoonk/core/plans/plan-tools-contract";
import { type RegionChoice } from "@zoonk/utils/language-regions";
import { type ReadingScript, type ScriptChoice } from "@zoonk/utils/reading-script";
import { createContext, use, useMemo } from "react";
import { useTodayInZone } from "../_utils/iso-date";
import { useKeepFocus } from "../_utils/use-keep-focus";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type CountryName, type SuggestedCountry } from "../country/country-choice";
import { type BasesAdviceStore, useBasesAdviceStore } from "./bases-advice-store";
import { LayoutSharedProvider } from "./layout-shared";
import { getPlanAdviceRevision } from "./plan-advice-revision";

/** The onboarding missions after a plan write, naming those it finished. */
export type PlanMissions = { onboardingMissions?: OnboardingMissionsView | null };

/**
 * `change` is null while the plan isn't built yet. `alreadyIn`: the plan already serves the subjects
 * a focus asks for as early as it can.
 */
export type PlanChangeOutcome = PlanMissions &
  (
    | { change: PathChangeView | null; status: "applied" }
    | { reason: "alreadyIn" | null; status: "unchanged" }
  );

/** `refused`: the plan as it now is doesn't allow it, and the page reads the plan again. */
export type PlanChangeReply = PlanChangeOutcome | { status: "refused" };

/** `refused`: the plan moved on since the change, so the answer no longer applies; null when it didn't save. */
export type PlanDecideReply = "refused" | "saved" | null;

/** What a change would do to the plan's lessons; `effect` is null while the plan is being built. */
export type PathChangePreview = {
  effect: PathChangeView["effect"];
  ready: boolean;
  unchanged: boolean;
};

/** Each action resolves to what it did, or null when it didn't work. */
export type PlanActions = {
  /** Brings back one row of what the plan leaves out, or one lesson of it; null when it didn't save. */
  addBack: (key: string) => Promise<PlanMissions | null>;
  change: (operations: PathLearnerOperation[]) => Promise<PlanChangeReply | null>;
  /** Nothing is saved. */
  preview: (operations: PathLearnerOperation[]) => Promise<PathChangePreview | null>;
  adviseOnBases: () => Promise<PathBasesAdvice | null>;
  decide: (answer: PlanChangeAnswer) => Promise<PlanDecideReply>;
  /** The change it made: null when the pick changed nothing or the plan isn't built yet. */
  chooseExamOption: (input: {
    group: string;
    subjects: string[];
  }) => Promise<(PlanMissions & { change: PathChangeView | null }) | null>;
  /** The run writing the setup lessons it needs, when they aren't written yet. */
  chooseTools: (input: {
    choice: ToolChoice;
    system: ToolSystem | null;
    tools: string[];
  }) => Promise<
    (PlanMissions & { change: PathChangeView | null }) | { generationId: string } | null
  >;
};

/** A null `buddy` uses the default buddy. */
export type PlanTutor = {
  decide?: (answer: PlanChangeAnswer) => Promise<PathChangeView | null>;
  buddy: Pick<LearnBuddy, "kind" | "name"> | null;
  href: string;
};

/** A language goal's country, for a language that has countries to pick from. */
type PlanCountry = {
  choices: readonly RegionChoice[];
  language: string;
  /** Resolves to whether it saved. The plan doesn't change. */
  onSave: (region: string | null) => Promise<boolean>;
  region: string | null;
};

/** The script a language goal's learner reads it in, for a language written two ways. */
type PlanReadingScript = {
  choices: readonly ScriptChoice[];
  language: string;
  /** Resolves to whether it saved. The plan doesn't change. */
  onSave: (script: ReadingScript) => Promise<boolean>;
  script: ReadingScript;
};

/** The country a goal's content is about, as core decides it. */
export type PlanContentCountry = {
  code: string;
  /** False for an exam's country, which the exam decides. */
  editable: boolean;
  kind: "content" | "exam";
  /** The goal's language, which names its countries. */
  language: string;
  name: string;
  /** Resolves to whether it saved; a saved country rebuilds the plan in the background. */
  onChange: (code: string) => Promise<boolean>;
  /** Starts the failed rebuild again; resolves to whether it started. */
  onRetry: () => Promise<boolean>;
  rebuild: "failed" | "none" | "preparing";
  suggested: readonly SuggestedCountry[];
};

export type PlanAudience = {
  built: "general" | "practitioner";
  choice: "general" | "practitioner" | null;
  /** Null when it didn't save. */
  onChange: (audience: "general" | "practitioner") => Promise<PlanMissions | null>;
  onRetry: () => Promise<boolean>;
  rebuild: "failed" | "none" | "preparing";
  switching: "general" | "practitioner" | null;
};

export type PlanGoal = {
  audience?: PlanAudience | null;
  contentCountry?: PlanContentCountry | null;
  country?: PlanCountry | null;
  /** A general goal's lessons use this country's examples, which isn't where the learner lives. */
  examplesCountry?: CountryName | null;
  displayName: string;
  kind: "exam" | "explain" | "language" | "learn";
  readingScript?: PlanReadingScript | null;
  /** Where the learner's days start and end for this goal; null counts them in UTC, as core does. */
  timeZone: string | null;
};

type PlanScreenValue = {
  actions: PlanActions;
  goal: PlanGoal;
  tutor?: PlanTutor;
  plan: PlanPathView;
  paused?: boolean;
  focusTestHref?: string;
  /** A path on the host; sharing adds the origin. */
  shareHref: string;
};

export const PLAN_TITLE_ID = "plan-title";

type PlanScreenContextValue = PlanScreenValue & {
  basesAdvice: BasesAdviceStore;
  /** Call as a save starts: if the save takes the focused control away, the plan's title gets focus. */
  keepFocus: () => void;
};

const PlanScreenContext = createContext<PlanScreenContextValue | null>(null);

function findPlanTitle() {
  return document.querySelector<HTMLElement>(`#${PLAN_TITLE_ID}`);
}

export function PlanScreenProvider({
  children,
  value,
}: {
  children: React.ReactNode;
  value: PlanScreenValue;
}) {
  const keepFocus = useKeepFocus(value.plan, findPlanTitle);
  const revision = useMemo(() => getPlanAdviceRevision(value.plan), [value.plan]);
  const basesAdvice = useBasesAdviceStore({ advise: value.actions.adviseOnBases, revision });

  return (
    <PlanScreenContext value={{ ...value, basesAdvice, keepFocus: () => keepFocus() }}>
      {/* One goal's: another goal's Plan starts with nothing of this one's requests. */}
      <LayoutSharedProvider key={value.plan.goalId}>{children}</LayoutSharedProvider>
    </PlanScreenContext>
  );
}

export function usePlanScreen(): PlanScreenContextValue {
  const value = use(PlanScreenContext);

  if (!value) {
    throw new Error("Plan components must be used within PlanScreen");
  }

  return value;
}

/** The learner's day for this goal, as an ISO date. */
export function usePlanToday(): string {
  return useTodayInZone(usePlanScreen().goal.timeZone);
}
