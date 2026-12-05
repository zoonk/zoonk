"use client";

import { MainAskTutor, type TutorViewer } from "@/components/learn/main-ask-tutor";
import { SessionCeremony } from "@/components/learn/session-ceremony";
import { useRouter } from "@/i18n/navigation";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
import { useReadAgainAfterWrites } from "@/lib/http/use-read-again-after-writes";
import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { type MockActions, MockScreen } from "@zoonk/learn/mock/mock-screen";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useMemo } from "react";
import {
  adaptPlanFromMockAction,
  endMockBreakAction,
  finishMockAction,
  gradeMockEssaysAction,
  recordMockPlayAction,
  saveMockAnswerAction,
  startMockSpeakingAction,
  submitMockSectionAction,
} from "./mock-actions";
import { MockSkeleton } from "./mock-skeleton";

type MockProps = { againHref: string; continueHref: string; mock: MockView; tutor: TutorViewer };

function MockVisit({ againHref, continueHref, mock, tutor }: MockProps) {
  const { blockId } = mock;
  const { bfcacheId, refresh } = useRouter();
  const target = useMemo(() => ({ blockId, kind: "mock" as const }), [blockId]);

  const actions = useMemo<MockActions>(
    () => ({
      adapt: () => adaptPlanFromMockAction(blockId, "skip", getLocalTimeZone()),
      answer: (input) => noteAppWrite(saveMockAnswerAction(blockId, input)),
      endBreak: () => noteAppWrite(endMockBreakAction(blockId)),
      finish: () => finishMockAction(blockId, getLocalTimeZone()),
      gradeEssays: () => gradeMockEssaysAction(blockId, getLocalTimeZone()),
      play: (setId) => noteAppWrite(recordMockPlayAction(blockId, setId)),
      refresh: () => refresh(),
      startSpeaking: () => noteAppWrite(startMockSpeakingAction(blockId)),
      submit: (section) =>
        noteAppWrite(submitMockSectionAction(blockId, section, getLocalTimeZone())),
    }),
    [blockId, refresh],
  );

  const exit = mock.purpose === "placement" ? continueHref : "/today";
  const waiting = useReadAgainAfterWrites(mock);

  const hrefs = useMemo(
    () => ({
      again: againHref,
      continue: continueHref,
      exit,
      mistakes: (mockId: string) =>
        `/mistakes/practice?${new URLSearchParams({ mockId, mockPage: blockId })}`,
      speakingTask: (conversationId: string) => `/conversation/${conversationId}?mock=${blockId}`,
    }),
    [againHref, blockId, continueHref, exit],
  );

  if (waiting) {
    return <MockSkeleton />;
  }

  return (
    // A link or redirect back opens the mock as the server has it now; Back and forward keep the
    // screen as it was.
    <MockScreen
      actions={actions}
      ask={<MainAskTutor {...tutor} size="task" target={target} />}
      buddy={tutor.buddy}
      hrefs={hrefs}
      key={`${bfcacheId}:${mock.status === "expired"}`}
      mock={mock}
      renderCeremony={(moments, onClose) => (
        <SessionCeremony buddy={tutor.buddy} moments={moments} onClose={onClose} />
      )}
    />
  );
}

export function MockClient(props: MockProps) {
  const { bfcacheId } = useRouter();
  return <MockVisit key={bfcacheId} {...props} />;
}
