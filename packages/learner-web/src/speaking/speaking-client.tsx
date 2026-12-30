"use client";
import {
  type CallHistory,
  type UnitCalls,
} from "@zoonk/core/language/conversations/call-page-contract";
import { type SpeakingPaperView } from "@zoonk/core/language/exam-speaking/speaking-contract";
import { SpeakingPracticeScreen } from "@zoonk/learn/language/exam-speaking/speaking-practice-screen";
import { useSearchParams } from "next/navigation";
import { callHref } from "../lib/language/call-href";
import { MENU_URLS } from "../lib/menu-urls";
import { loadCalls } from "./load-calls";

export function SpeakingClient({
  calls,
  history,
  paper,
}: {
  calls: UnitCalls;
  history: CallHistory;
  paper: SpeakingPaperView | null;
}) {
  const searchParams = useSearchParams();

  return (
    <SpeakingPracticeScreen
      backHref={MENU_URLS.practice}
      calls={calls}
      history={history}
      more={(cursor) => loadCalls({ cursor, goalId: calls.goalId })}
      key={calls.goalId}
      openTask={searchParams.get("task")}
      paper={paper}
      preview={(source) =>
        callHref({ from: "speaking", source: { ...source, goalId: calls.goalId } })
      }
      resultHref={(id) => `/conversation/${id}?from=speaking`}
    />
  );
}
