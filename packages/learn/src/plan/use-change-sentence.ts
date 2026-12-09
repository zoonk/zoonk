"use client";

import { FOCUS_TEST_SOURCE } from "@zoonk/core/learner/placement/focus-test-contract";
import { OWN_LEVEL_SOURCE } from "@zoonk/core/plans/own-level-contract";
import { BALANCED_LANGUAGE_SOURCE } from "@zoonk/core/plans/plan-change-contract";
import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { useExtracted, useFormatter } from "next-intl";
import { useFormatIsoDate } from "../_utils/iso-date";
import { useSentenceSpace } from "../_utils/locale";
import { type ChangeEffect } from "../plan-diff/change-names";
import { usePlanScreen } from "./plan-context";
import { useOperationQuestion } from "./use-operation-question";
import { useOperationStatement } from "./use-operation-statement";
import { useShortList } from "./use-short-list";
import { type PlanChangeContent, useSystemChangeSentence } from "./use-system-change-sentence";

/** A notice that gives only a likely date asks about that date; every other date reads as any date. */
function useEstimatedDateQuestion() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return function estimatedDateQuestion({
    operations,
  }: Pick<PlanChangeContent, "operations">): string | null {
    const day = operations.find((operation) => operation.kind === "setNoticeDate");

    return day?.kind === "setNoticeDate" && day.estimated
      ? t("Set your exam date to around {date}?", { date: formatDate(day.targetDate, "sentence") })
      : null;
  };
}

function useSourceReason() {
  const t = useExtracted();

  return function sourceReason(change: Pick<PlanChangeContent, "source">): string | null {
    return change.source === BALANCED_LANGUAGE_SOURCE
      ? t({
          description:
            "Why Zoonk asks whether a language plan should practice every skill evenly instead of conversation: the learner skipped most of the short calls after their units.",
          message: "You skipped most of your calls lately.",
        })
      : null;
  };
}

/**
 * What an applied change says once it's saved. A switch of whom the lessons are for says nothing
 * here: its new lessons are still being written, and the goal's rebuild says how that goes.
 */
export function useAppliedLine() {
  const t = useExtracted();

  return function appliedLine(effect?: ChangeEffect | null): string | null {
    return effect?.audience ? null : t("Done.");
  };
}

type ChangeWords = {
  /** The question a proposal asks, or what an applied change did. */
  title: string;
  /** At most one supporting sentence: the proposal's own reason, or what a mixed change holds. */
  why: string | null;
};

/**
 * A change nobody applied yet asks a question in the learner's words; once applied it says what
 * it did. The lessons it moves are never said here: that's its effect (`PlanEffectDiff`).
 */
export function useChangeWords() {
  const t = useExtracted();
  const format = useFormatter();
  const shortList = useShortList();
  const question = useOperationQuestion();
  const statement = useOperationStatement();
  const estimatedDateQuestion = useEstimatedDateQuestion();
  const systemSentence = useSystemChangeSentence();
  const space = useSentenceSpace();
  const sourceReason = useSourceReason();

  const statements = (change: PlanChangeContent): string =>
    change.operations
      .map((operation) => statement({ document: change.examDocument, operation }))
      .join(space);

  const asked = (change: PlanChangeContent): ChangeWords => {
    const [first, ...others] = change.operations;
    const estimated = estimatedDateQuestion(change);

    if (estimated) {
      return { title: estimated, why: change.reason };
    }

    const own = first && others.length === 0 ? question(first) : null;

    if (own) {
      return { title: own, why: change.reason ?? sourceReason(change) };
    }

    return {
      title: t("Change your plan?"),
      why: change.reason ?? (change.operations.length > 0 ? statements(change) : null),
    };
  };

  return (change: PlanChangeContent): ChangeWords => {
    const [first] = change.operations;
    const system = systemSentence(change);

    if (system) {
      return { title: system, why: null };
    }

    if (change.source === OWN_LEVEL_SOURCE && first?.kind === "addSkills") {
      return {
        title: t("For your new level, these come first: {skills}.", {
          skills: shortList(
            first.skills.map((skill) => skill.name),
            "topics",
          ),
        }),
        why: null,
      };
    }

    if (
      change.source === FOCUS_TEST_SOURCE &&
      first?.kind === "focusAreas" &&
      first.areas.length > 0
    ) {
      return {
        title: t({
          description:
            "{subjects} lists exam subjects: the Focus test found the learner should study them before the others.",
          message: "Your Focus test suggests starting with {subjects}.",
          values: { subjects: format.list(first.areas, { type: "conjunction" }) },
        }),
        why: null,
      };
    }

    if (["proposed", "declined", "replaced"].includes(change.status)) {
      return asked(change);
    }

    return {
      title: change.operations.length > 0 ? statements(change) : t("Your plan changed."),
      why: null,
    };
  };
}

/** On the Plan, whose changes follow its own exam document. */
export function usePlanChangeSentence() {
  const { plan } = usePlanScreen();
  const words = useChangeWords();

  return (change: PathChangeView): string =>
    words({ ...change, examDocument: plan.examDocument }).title;
}

export function useOfficialDateLine() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return function officialDateLine(
    change: Pick<PathChangeView, "officialDate" | "status">,
  ): string | null {
    return change.status === "proposed" && change.officialDate
      ? t("The official exam date is {date}.", {
          date: formatDate(change.officialDate.date, "sentence"),
        })
      : null;
  };
}
