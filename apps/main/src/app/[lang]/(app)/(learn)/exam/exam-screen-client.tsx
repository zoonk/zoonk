"use client";

import { type MockOptionsView } from "@zoonk/core/exams/mocks/mock-contract";
import { type ExamView } from "@zoonk/core/exams/view/exam-view-contract";
import { type ExamActions, type ExamHrefs, ExamScreen } from "@zoonk/learn/exam/exam-screen";
import { useHearMissions } from "@zoonk/learn/missions/mission-done-context";
import { MockEntryButton, getMockEntryTarget } from "@zoonk/learn/mock/mock-entry";
import { callHref } from "@zoonk/learner-web/lib/language/call-href";
import { MOCK_ENTRY_HREFS } from "@zoonk/learner-web/lib/mocks/mock-entry-hrefs";
import { changePlanAction } from "@zoonk/learner-web/plan/journey-actions";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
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
  const hear = useHearMissions();

  const actions = useMemo<ExamActions>(
    () => ({
      report: (input) => reportExamResultAction(goalId, input, getLocalTimeZone()),
      setDate: async (targetDate) => {
        const outcome = await hear(
          changePlanAction(goalId, [{ kind: "setTargetDate", targetDate }]),
        );

        return outcome?.status === "applied";
      },
    }),
    [goalId, hear],
  );

  const hrefs: ExamHrefs = {
    back: "/plan",
    callTask: (task) => callHref({ from: "exam", source: { goalId, kind: "examSpeaking", task } }),
    challenge: (planItemId) => `/challenge/${planItemId}`,
    examTask: (conversationId) => `/conversation/${conversationId}?from=exam`,
    mock: (blockId) => `/mock/${blockId}`,
    speakingMock: callHref({ from: "exam", source: { goalId, kind: "speakingMock" } }),
  };

  const runningId = exam.runningMocks[0]?.id ?? null;

  const mockAction =
    mocks && getMockEntryTarget({ hrefs: MOCK_ENTRY_HREFS, runningId, view: mocks }) ? (
      <MockEntryButton hrefs={MOCK_ENTRY_HREFS} runningId={runningId} view={mocks} />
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
