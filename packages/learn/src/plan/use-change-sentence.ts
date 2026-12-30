"use client";

import { FOCUS_TEST_SOURCE, OWN_LEVEL_SOURCE } from "@zoonk/core/plans/plan-change-sources";
import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { useExtracted, useFormatter } from "next-intl";
import { useFormatIsoDate } from "../_utils/iso-date";
import { useSentenceSpace } from "../_utils/locale";
import { useTopicNames } from "../plan-diff/change-names";
import { usePlanScreen } from "./plan-context";
import { useOperationQuestion } from "./use-operation-question";
import { useOperationStatement } from "./use-operation-statement";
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

type ChangeWords = {
  /** The question a proposal asks, or what an applied change did. */
  title: string;
  /** The proposal's own reason, or a line for each change a mixed one holds. */
  why: string[];
};

/**
 * A change nobody applied yet asks a question in the learner's words; once applied it says what
 * it did. The lessons it moves are never said here: that's its effect (`PlanEffectDiff`).
 */
export function useChangeWords() {
  const t = useExtracted();
  const format = useFormatter();
  const topicNames = useTopicNames();
  const question = useOperationQuestion();
  const statement = useOperationStatement();
  const estimatedDateQuestion = useEstimatedDateQuestion();
  const systemSentence = useSystemChangeSentence();
  const space = useSentenceSpace();

  const statements = ({
    examDocument: document,
    operations,
  }: Pick<PlanChangeContent, "examDocument" | "operations">): string[] =>
    operations.map((operation) => statement({ document, operation }));

  const asked = (change: PlanChangeContent): ChangeWords => {
    const [first, ...others] = change.operations;
    const estimated = estimatedDateQuestion(change);
    const reason = change.reason ? [change.reason] : [];

    if (estimated) {
      return { title: estimated, why: reason };
    }

    const own = first && others.length === 0 ? question(first) : null;

    if (own) {
      return { title: own, why: reason };
    }

    return {
      title: t("Change your plan?"),
      why: change.reason
        ? reason
        : statements({
            ...change,
            // The card draws the mocks it dates as rows.
            operations: change.operations.filter((operation) => operation.kind !== "addMockTurns"),
          }),
    };
  };

  return (change: PlanChangeContent): ChangeWords => {
    const [first] = change.operations;
    const system = systemSentence(change);

    if (system) {
      return { title: system, why: [] };
    }

    if (change.source === OWN_LEVEL_SOURCE && first?.kind === "addSkills") {
      return {
        title: t("For your new level, these come first: {skills}.", {
          skills: topicNames(first.skills.map((skill) => skill.name)),
        }),
        why: [],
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
        why: [],
      };
    }

    if (["proposed", "declined", "replaced"].includes(change.status)) {
      return asked(change);
    }

    return { title: statements(change).join(space) || t("Your plan changed."), why: [] };
  };
}

/** On All stages, whose changes follow its own exam document. */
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
    change: Pick<PathChangeView, "officialDate" | "operations" | "status">,
  ): string | null {
    if (change.status !== "proposed" || !change.officialDate) {
      return null;
    }

    const target = change.operations.findLast((op) => op.kind === "setTargetDate");
    const date = formatDate(change.officialDate.date, "sentence");

    return target && target.targetDate > change.officialDate.date
      ? t("That’s after the official exam date, {date}.", { date })
      : t("The official exam date is {date}.", { date });
  };
}
