"use client";

import { type SpeakingPaperView } from "@zoonk/core/language/exam-speaking/speaking-contract";
import { SpeakingExamScreen } from "@zoonk/learn/language/exam-speaking/speaking-paper-section";
import { callHref } from "../lib/language/call-href";
import { MENU_URLS } from "../lib/menu-urls";

export function SpeakingExamClient({
  goalId,
  paper,
}: {
  goalId: string;
  paper: SpeakingPaperView;
}) {
  return (
    <SpeakingExamScreen
      backHref={MENU_URLS.speaking}
      key={goalId}
      paper={paper}
      resultHref={(id) => `/conversation/${id}?from=speaking`}
      taskHref={(task) =>
        callHref({ from: "speaking", source: { goalId, kind: "examSpeaking", task } })
      }
    />
  );
}
