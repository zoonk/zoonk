"use client";

import { type EssayDraft, type EssayView } from "@zoonk/core/exams/essays/essay-contract";
import { type WritingActions, WritingScreen } from "@zoonk/learn/writing/writing-screen";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useRef } from "react";
import { useRouter } from "../i18n/navigation";
import {
  saveWritingDraftFromBrowser,
  startWritingFromBrowser,
} from "../lib/essays/writing-requests";
import { postToApp } from "../lib/http/post-to-app";
import { useReadAgainAfterWrites } from "../lib/http/use-read-again-after-writes";
import { finishStudyBlockAction } from "../lib/session/study-session-actions";
import { useTellStory } from "../lib/session/use-tell-story";
import { EssaySkeleton } from "./essay-skeleton";

/**
 * Every answer still being graded is recorded before the block is finished, so the block counts
 * it. An answer sent again while its earlier send is out joins that request.
 */
type EssayProps = { answersHref: string | null; essay: EssayView };

function EssayVisit({ answersHref, essay }: EssayProps) {
  const waiting = useReadAgainAfterWrites(essay);
  const tellStory = useTellStory();
  const router = useRouter();
  const grading = useRef<Promise<unknown>>(Promise.resolve());
  const sending = useRef(new Map<string, Promise<EssayDraft | null>>());
  const ids = { blockId: essay.blockId, sessionId: essay.sessionId };

  const actions: WritingActions = {
    finish: async () => {
      await grading.current;
      const outcome = await finishStudyBlockAction({ ...ids, timeZone: getLocalTimeZone() });

      if (outcome.status !== "finished") {
        return false;
      }

      return tellStory(outcome.moment);
    },
    saveDraft: (draft, { keepalive }) =>
      saveWritingDraftFromBrowser({ blockId: essay.blockId, draft, keepalive }),
    start: async ({ previousAttemptId }) => {
      const answer = await startWritingFromBrowser({ blockId: essay.blockId, previousAttemptId });
      return answer === "notWriting" ? { status: "failed" } : answer;
    },
    submit: (input) => {
      const key = `${input.admissionId}:${input.text}`;
      const sent = sending.current.get(key);

      if (sent) {
        return sent;
      }

      const request = postToApp<EssayDraft | "blockNotActive">({
        body: { ...input, timeZone: getLocalTimeZone() },
        path: `/api/essays/${encodeURIComponent(essay.blockId)}/submissions`,
      }).then((result) => {
        if (result !== "blockNotActive") {
          return result;
        }

        // The block was finished or skipped elsewhere; reading it again shows it closed.
        router.refresh();
        return null;
      });

      sending.current.set(key, request);
      void request.then(() => sending.current.delete(key));
      grading.current = Promise.allSettled([grading.current, request]);
      return request;
    },
  };

  if (waiting) {
    return <EssaySkeleton />;
  }

  return (
    <WritingScreen
      actions={actions}
      essay={essay}
      hrefs={{ answers: answersHref, exit: "/today" }}
    />
  );
}

export function EssayClient(props: EssayProps) {
  const { bfcacheId } = useRouter();
  return <EssayVisit key={bfcacheId} {...props} />;
}
