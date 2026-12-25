"use client";

import { useExtracted } from "next-intl";
import { type SyllabusSectionSubject } from "./syllabus-section-view";
import { type SyllabusSubject } from "./syllabus-types";
import { useNotPlannedReason } from "./topic-note";

export type SubjectBar = { known: number; studied: number };

type SubjectProgress = { bar: SubjectBar | null; label: string };

export function getSubjectBar(
  subject: Pick<SyllabusSubject, "lessonsDone" | "lessonsKnown" | "lessonsTotal" | "preparation">,
): SubjectBar {
  if (subject.preparation !== null) {
    return { known: 0, studied: subject.preparation };
  }

  if (subject.lessonsTotal === 0) {
    return { known: 0, studied: 0 };
  }

  return {
    known: subject.lessonsKnown / subject.lessonsTotal,
    studied: subject.lessonsDone / subject.lessonsTotal,
  };
}

export function getSubjectShare(bar: SubjectBar): number {
  return Math.min(1, Math.max(0, bar.studied + bar.known));
}

export function useKnownLine() {
  const t = useExtracted();

  return function knownLine({
    subject,
    topicCount,
  }: {
    subject: Pick<SyllabusSubject, "lessonsKnown" | "topicsKnown">;
    topicCount: number;
  }): string | null {
    if (subject.topicsKnown !== null && topicCount > 0) {
      return subject.topicsKnown > 0
        ? t("{count, plural, one {# topic you already know} other {# topics you already know}}", {
            count: subject.topicsKnown,
          })
        : null;
    }

    return subject.lessonsKnown > 0
      ? t("{count, plural, one {# lesson you already know} other {# lessons you already know}}", {
          count: subject.lessonsKnown,
        })
      : null;
  };
}

export function useSubjectProgress({ isModule }: { isModule: boolean }) {
  const t = useExtracted();
  const reasonText = useNotPlannedReason({ isModule });

  return (subject: SyllabusSectionSubject): SubjectProgress => {
    if (subject.notPlannedReason) {
      const label =
        subject.notPlannedReason === "skipped"
          ? t("Skipped · your choice")
          : reasonText(subject.notPlannedReason);

      return { bar: null, label: label ?? "" };
    }

    const lessons = t(
      "{total, plural, one {{done, number} of # lesson} other {{done, number} of # lessons}}",
      { done: subject.lessonsDone, total: subject.lessonsTotal },
    );

    // The exam doesn't test it, so its row counts lessons where the others show preparation.
    if (subject.extra) {
      return { bar: null, label: lessons };
    }

    if (!isModule && subject.preparation === null) {
      return { bar: null, label: t("Not measured yet") };
    }

    return { bar: getSubjectBar(subject), label: lessons };
  };
}
