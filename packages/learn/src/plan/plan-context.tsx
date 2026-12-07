"use client";

import { type PlanBasesAdvice } from "@zoonk/core/plans/plan-bases-advice-contract";
import { type LearnerPlanOperation } from "@zoonk/core/plans/plan-contract";
import { type PlanChangeAnswer } from "@zoonk/core/plans/plan-decision-contract";
import { type PlanChangePreview } from "@zoonk/core/plans/plan-preview-contract";
import { type ToolChoice, type ToolSystem } from "@zoonk/core/plans/plan-tools-contract";
import { type PlanChangeView, type PlanView } from "@zoonk/core/plans/plan-view-contract";
import { type PlanTimeToCover } from "@zoonk/core/plans/time-advice-contract";
import { type RegionChoice } from "@zoonk/utils/language-regions";
import { type ReadingScript, type ScriptChoice } from "@zoonk/utils/reading-script";
import { createContext, use, useEffect, useMemo, useRef, useState } from "react";
import { type FocusTarget, useKeepFocus } from "../_utils/use-keep-focus";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type CountryName, type SuggestedCountry } from "../country/country-choice";
import { type BasesAdviceStore, useBasesAdviceStore } from "./bases-advice-store";
import { LayoutSharedProvider } from "./layout-shared";
import { getPlanAdviceRevision, getPlanToday } from "./plan-advice-revision";

/**
 * `change` is null while the plan isn't built yet. `minutes`, or else `date`: the daily time or the
 * end date that fits more of the subjects a focus names, when that's why nothing changed.
 */
export type PlanChangeOutcome =
  | { change: PlanChangeView | null; status: "applied" }
  | {
      date: string | null;
      minutes: number | null;
      reason: "alreadyIn" | "cantMove";
      status: "unchanged";
    };

/** `refused`: the plan as it now is doesn't allow it, and the page reads the plan again. */
export type PlanChangeReply = PlanChangeOutcome | { status: "refused" };

/** Each action resolves to what it did, or null when it didn't work. */
export type PlanActions = {
  change: (operations: LearnerPlanOperation[]) => Promise<PlanChangeReply | null>;
  /** Nothing is saved. */
  preview: (operations: LearnerPlanOperation[]) => Promise<PlanChangePreview | null>;
  /**
   * Nothing is saved and the plan isn't read again, so the page and its prefetched links stay as
   * they are.
   */
  findTimeToCover: () => Promise<PlanTimeToCover | null>;
  adviseOnBases: () => Promise<PlanBasesAdvice | null>;
  decide: (answer: PlanChangeAnswer) => Promise<boolean>;
  /** The change it made: null when the pick changed nothing or the plan isn't built yet. */
  chooseExamOption: (input: {
    group: string;
    subjects: string[];
  }) => Promise<{ change: PlanChangeView | null } | null>;
  /** The run writing the setup lessons it needs, when they aren't written yet. */
  chooseTools: (input: {
    choice: ToolChoice;
    system: ToolSystem | null;
    tools: string[];
  }) => Promise<boolean | { generationId: string }>;
  /** Shows the plan as it now is, such as when a check finds it already holds what was offered. */
  readPlanAgain: () => void;
};

/** A null `buddy` uses the default buddy. */
export type PlanTutor = { buddy: Pick<LearnBuddy, "kind" | "name"> | null; href: string };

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
  onChange: (audience: "general" | "practitioner") => Promise<boolean>;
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
};

type PlanScreenValue = {
  actions: PlanActions;
  goal: PlanGoal;
  tutor?: PlanTutor;
  plan: PlanView;
  paused?: boolean;
  focusTestHref?: string;
  openFocus?: boolean;
  /** A path on the host; sharing adds the origin. */
  shareHref: string;
};

type TimeToCoverState =
  | { status: "idle" }
  | { revision: string; status: "building" | "failed" | "pending" }
  | { revision: string; status: "answered"; time: PlanTimeToCover };

type TimeToCoverSearch = { promise: Promise<PlanTimeToCover | null>; revision: string };

type FindOutcome =
  | { status: "answered"; time: PlanTimeToCover }
  | { status: "building" | "failed" | "stale" };

type TimeToCoverStore = {
  find: (request: () => Promise<PlanTimeToCover | null>) => Promise<FindOutcome>;
  state: TimeToCoverState;
};

export const PLAN_TITLE_ID = "plan-title";

/** Read it in handlers, never while rendering. */
type PlanChanges = { isSaving: () => boolean };

type PlanScreenContextValue = PlanScreenValue & {
  /** The learner's day as core marked it, so the server's render and hydration agree. */
  today: string;
  changes: PlanChanges;
  timeToCover: TimeToCoverStore;
  basesAdvice: BasesAdviceStore;
  /**
   * Call as a save starts: if the save takes the focused control away, focus moves to `target` or
   * the plan's title.
   */
  keepFocus: (target?: FocusTarget) => void;
};

export const PlanScreenContext = createContext<PlanScreenContextValue | null>(null);

function findPlanTitle() {
  return document.querySelector<HTMLElement>(`#${PLAN_TITLE_ID}`);
}

const IDLE: TimeToCoverState = { status: "idle" };

function useTimeToCoverStore(revision: string): TimeToCoverStore {
  const [stored, setStored] = useState<TimeToCoverState>(IDLE);
  const latest = useRef(revision);
  const search = useRef<TimeToCoverSearch | null>(null);
  const state = stored.status !== "idle" && stored.revision === revision ? stored : IDLE;

  useEffect(() => {
    latest.current = revision;
  }, [revision]);

  const settle = (promise: Promise<PlanTimeToCover | null>) =>
    void promise.then((time) => {
      if (search.current?.promise === promise) {
        search.current = null;
      }

      const next: TimeToCoverState = time?.ready
        ? { revision, status: "answered", time }
        : { revision, status: time ? "building" : "failed" };

      setStored((current) =>
        current.status === "pending" && current.revision === revision ? next : current,
      );
    });

  const find = async (request: () => Promise<PlanTimeToCover | null>): Promise<FindOutcome> => {
    if (state.status === "answered") {
      return { status: "answered", time: state.time };
    }

    const running = search.current?.revision === revision ? search.current.promise : null;
    const promise = running ?? request();

    if (!running) {
      search.current = { promise, revision };
      setStored({ revision, status: "pending" });
      settle(promise);
    }

    const time = await promise;

    if (latest.current !== revision) {
      return { status: "stale" };
    }

    return time?.ready ? { status: "answered", time } : { status: time ? "building" : "failed" };
  };

  return { find, state };
}

/**
 * A ref, not state: a save starts inside its transition, where a state update would only show once
 * it's done.
 */
function useCountedChanges(actions: PlanActions): { actions: PlanActions; changes: PlanChanges } {
  const saving = useRef(0);

  const countedActions = useMemo((): PlanActions => {
    const counted = <Result,>(save: () => Promise<Result>): Promise<Result> => {
      saving.current += 1;

      return save().finally(() => {
        saving.current -= 1;
      });
    };

    return {
      ...actions,
      change: (operations) => counted(() => actions.change(operations)),
      chooseExamOption: (input) => counted(() => actions.chooseExamOption(input)),
      chooseTools: (input) => counted(() => actions.chooseTools(input)),
      decide: (input) =>
        input.status === "applied" || input.status === "undone"
          ? counted(() => actions.decide(input))
          : actions.decide(input),
    };
  }, [actions]);

  const changes = useMemo(() => ({ isSaving: () => saving.current > 0 }), []);

  return { actions: countedActions, changes };
}

export function PlanScreenProvider({
  children,
  value,
}: {
  children: React.ReactNode;
  value: PlanScreenValue;
}) {
  const today = getPlanToday(value.plan);

  const keepFocus = useKeepFocus(value.plan, findPlanTitle);

  const revision = useMemo(
    () => getPlanAdviceRevision({ plan: value.plan, today }),
    [today, value.plan],
  );

  const timeToCover = useTimeToCoverStore(revision);
  const basesAdvice = useBasesAdviceStore({ advise: value.actions.adviseOnBases, revision });
  const { actions, changes } = useCountedChanges(value.actions);

  return (
    <PlanScreenContext
      value={{ ...value, actions, basesAdvice, changes, keepFocus, timeToCover, today }}
    >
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

/** What fits is measured over the subjects the plan kept, so "everything" means only those. */
export function useSubjectsTakenOut(): boolean {
  const { plan } = usePlanScreen();
  return plan.areas.some((area) => area.skipped);
}
