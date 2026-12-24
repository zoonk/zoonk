"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { getGivenPath } from "@/lib/learn-paths";
import { getSituationPagePath } from "@/lib/practice-paths";
import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { endAction, endCallAction, reviewAction } from "./practice-actions";
import { PracticeCall } from "./practice-call";
import { PracticeChat } from "./practice-chat";
import { PracticeEndScreen } from "./practice-end";
import { PracticeHelp } from "./practice-help";
import { usePracticeEnd } from "./use-practice-end";

/** One practice, from its first line to how it ended. The press that ends it also asks for the moment. */
export function PracticeScreen({
  company,
  practice,
  runId,
}: {
  company: string;
  practice: SeenPractice;
  runId: string;
}) {
  const { askForReview, end, ended, isEnding, isReviewing } = usePracticeEnd({
    askEnd: () => endAction({ company, runId }),
    askReview: () => reviewAction({ company, runId }),
    practice,
  });

  // Whoever tries a page they're writing goes back to it.
  // Part of a course, it goes on there: the lessons about what they missed are next.
  const practiceHref = practice.courseId
    ? getGivenPath(company, practice.courseId)
    : getCompanyPath(company, "/practice");

  const exitHref = practice.tryOf
    ? getSituationPagePath({ company, situationId: practice.tryOf })
    : practiceHref;

  async function saveCall(lastSaid: string) {
    const failed = await endCallAction({ company, lastSaid, runId }).catch(() => true);

    if (failed) {
      return "failed";
    }

    askForReview();
    return "saved";
  }

  if (practice.help) {
    return <PracticeHelp exitHref={exitHref} help={practice.help} />;
  }

  if (!ended && practice.channel === "phone") {
    return (
      <PracticeCall
        company={company}
        exitHref={exitHref}
        onSave={saveCall}
        practice={practice}
        runId={runId}
      />
    );
  }

  if (!ended) {
    return (
      <PracticeChat
        company={company}
        exitHref={exitHref}
        isEnding={isEnding}
        onEnd={end}
        practice={practice}
        runId={runId}
      />
    );
  }

  return (
    <PracticeEndScreen
      company={company}
      end={ended}
      exitHref={exitHref}
      isReviewing={isReviewing}
      onReview={askForReview}
      practice={practice}
      runId={runId}
      title={practice.title}
    />
  );
}
