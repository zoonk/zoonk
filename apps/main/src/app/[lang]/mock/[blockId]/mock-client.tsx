"use client";

import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type MockActions, MockScreen } from "@zoonk/learn/mock/mock-screen";
import { MainAskTutor, type TutorViewer } from "@zoonk/learner-web/components/learn/main-ask-tutor";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { getFromBrowser } from "@zoonk/learner-web/lib/api/browser-api";
import { noteAppWrite, noteSettledAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { useReadAgainAfterWrites } from "@zoonk/learner-web/lib/http/use-read-again-after-writes";
import { isJsonObject } from "@zoonk/utils/json";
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

type MockProps = {
  againHref: string;
  answersHrefs: Readonly<Record<string, string | null>>;
  continueHref: string;
  mock: MockView;
  tutor: TutorViewer;
};

/** A handed-in mock, graded or still waiting for a typed answer's grade. */
function isResult(body: unknown): body is MockView {
  return (
    isJsonObject(body) &&
    (body.status === "finished" || body.status === "handedIn") &&
    Array.isArray(body.essays)
  );
}

const FILE_NAME = /filename="(?<name>[^"]+)"/u;

/** The finished mock as the API's download, in the page's language, named as the API names it. */
async function readExport({
  blockId,
  language,
}: {
  blockId: string;
  language: string;
}): Promise<{ file: Blob; name: string } | null> {
  const response = await getFromBrowser(`/v1/mocks/${encodeURIComponent(blockId)}/export`, {
    language,
  });

  if (!response?.ok) {
    return null;
  }

  const name = FILE_NAME.exec(response.headers.get("content-disposition") ?? "")?.groups?.name;
  return { file: await response.blob(), name: name ?? "zoonk-mock.md" };
}

async function readResult(blockId: string): Promise<MockView | null> {
  const response = await getFromBrowser(`/v1/mocks/${encodeURIComponent(blockId)}`);
  const body: unknown = response?.ok ? await response.json() : null;
  return isResult(body) ? body : null;
}

function MockVisit({ againHref, answersHrefs, continueHref, mock, tutor }: MockProps) {
  const { blockId } = mock;
  const { bfcacheId, refresh } = useRouter();
  const locale = useAppLocale();
  const target = useMemo(() => ({ blockId, kind: "mock" as const }), [blockId]);

  const actions = useMemo<MockActions>(
    () => ({
      adapt: () => adaptPlanFromMockAction(blockId, "skip", getLocalTimeZone()),
      answer: (input) => noteAppWrite(saveMockAnswerAction(blockId, input)),
      endBreak: () => noteAppWrite(endMockBreakAction(blockId)),
      exportFile: () => readExport({ blockId, language: locale }),
      finish: () => finishMockAction(blockId, getLocalTimeZone()),
      gradeEssays: () => gradeMockEssaysAction(blockId, getLocalTimeZone()),
      onEssayGraded: noteSettledAppWrite,
      play: (setId) => noteAppWrite(recordMockPlayAction(blockId, setId)),
      readResult: () => readResult(blockId),
      refresh: () => refresh(),
      startSpeaking: () => noteAppWrite(startMockSpeakingAction(blockId)),
      submit: (section) =>
        noteAppWrite(submitMockSectionAction(blockId, section, getLocalTimeZone())),
    }),
    [blockId, locale, refresh],
  );

  const waiting = useReadAgainAfterWrites(mock);

  const hrefs = useMemo(
    () => ({
      again: againHref,
      answers: (itemId: string) => answersHrefs[itemId] ?? null,
      continue: continueHref,
      exit: "/today",
      mistakes: (mockId: string) =>
        `/mistakes/practice?${new URLSearchParams({ mockId, mockPage: blockId })}`,
      speakingTask: (conversationId: string) => `/conversation/${conversationId}?mock=${blockId}`,
    }),
    [againHref, answersHrefs, blockId, continueHref],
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
    />
  );
}

export function MockClient(props: MockProps) {
  const { bfcacheId } = useRouter();
  return <MockVisit key={bfcacheId} {...props} />;
}
