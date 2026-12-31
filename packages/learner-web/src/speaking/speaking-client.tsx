"use client";

import { type UnitCalls } from "@zoonk/core/language/conversations/call-page-contract";
import { SpeakingPracticeScreen } from "@zoonk/learn/language/exam-speaking/speaking-practice-screen";
import { callHref } from "../lib/language/call-href";
import { MENU_URLS } from "../lib/menu-urls";

export function SpeakingClient({ calls }: { calls: UnitCalls }) {
  return (
    <SpeakingPracticeScreen
      backHref={MENU_URLS.practice}
      calls={calls}
      callsHref={MENU_URLS.calls}
      examHref={MENU_URLS.speakingExam}
      key={calls.goalId}
      preview={(source) =>
        callHref({ from: "speaking", source: { ...source, goalId: calls.goalId } })
      }
    />
  );
}
