"use client";

import { useOpenLanguageConversation } from "@/lib/language/use-start-language-conversation";
import { MOCK_ENTRY_HREFS } from "@/lib/mocks/mock-entry-hrefs";
import { type MockOptionsView } from "@zoonk/core/exams/mocks/mock-contract";
import { type ExamView } from "@zoonk/core/exams/view/exam-view-contract";
import { type ExamActions, type ExamHrefs, ExamScreen } from "@zoonk/learn/exam/exam-screen";
import { MockEntryButton, getMockEntryTarget } from "@zoonk/learn/mock/mock-entry";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { changePlanAction } from "../plan/journey-actions";
import { reportExamResultAction } from "./exam-actions";

export function ExamScreenClient({
  exam,
  mocks,
}: {
  exam: ExamView;
  mocks: MockOptionsView | null;
}) {
  const { goalId } = exam;
  const searchParams = useSearchParams();
  const openConversation = useOpenLanguageConversation({ from: "exam" });

  const actions = useMemo<ExamActions>(
    () => ({
      report: (input) => reportExamResultAction(goalId, input, getLocalTimeZone()),
      setDate: async (targetDate) => {
        const outcome = await changePlanAction(goalId, [{ kind: "setTargetDate", targetDate }]);
        return outcome?.status === "applied";
      },
      startExamTask: (task) => openConversation({ goalId, kind: "examSpeaking", task }),
      startSpeakingMock: () => openConversation({ goalId, kind: "speakingMock" }),
    }),
    [goalId, openConversation],
  );

  const hrefs: ExamHrefs = {
    back: "/plan",
    challenge: (planItemId) => `/challenge/${planItemId}`,
    examTask: (conversationId) => `/conversation/${conversationId}?from=exam`,
    mock: (blockId) => `/mock/${blockId}`,
  };

  const runningId = exam.runningMocks[0]?.id ?? null;

  const mockAction =
    mocks && getMockEntryTarget({ hrefs: MOCK_ENTRY_HREFS, runningId, view: mocks }) ? (
      <MockEntryButton
        extra={exam.nextMock !== null}
        hrefs={MOCK_ENTRY_HREFS}
        runningId={runningId}
        view={mocks}
      />
    ) : null;

  return (
    <ExamScreen
      actions={actions}
      exam={exam}
      hrefs={hrefs}
      mockAction={mockAction}
      opensAt={searchParams.get("section") === "speaking" ? "speaking" : null}
      openSpeakingTask={searchParams.get("task")}
    />
  );
}
