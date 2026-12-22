"use client";

import {
  attachGoalFile,
  attachGoalLink,
  attachGoalText,
  readUploadStatus,
} from "@/lib/goals/goal-uploads";
import { answerUploadRequest } from "@/lib/goals/research-uploads";
import { dismissUploadRequestAction } from "@/lib/goals/upload-request-actions";
import { type GoalUploadRequest } from "@zoonk/core/library/sources/goal-upload-request";
import {
  Suggestion,
  SuggestionContent,
  SuggestionLine,
  SuggestionOpen,
  SuggestionResult,
  SuggestionSummary,
} from "@zoonk/learn/_components/suggestion";
import { usePlayMissionDone } from "@zoonk/learn/missions/mission-done-context";
import { type AttachedSource } from "@zoonk/learn/onboarding/onboarding-actions";
import {
  UploadRequestCard,
  type UploadRequestView,
  useAnsweredUploadRead,
  useRequestCopy,
} from "@zoonk/learn/research/upload-request-card";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { FileSearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/**
 * The host keeps the learner's answer, so it thanks after `onAnswered` while the upload is read, asks
 * again after `onUnreadable` and takes the ask away after `onDismissed`.
 */
export function UploadRequestClient({
  answered,
  onAnswered,
  onDismissed,
  onUnreadable,
  request,
}: {
  answered: AttachedSource | null;
  onAnswered: (source: AttachedSource) => void;
  onDismissed: () => void;
  onUnreadable: (source: AttachedSource) => void;
  request: GoalUploadRequest & UploadRequestView;
}) {
  const t = useExtracted();
  const router = useRouter();
  const playMissionDone = usePlayMissionDone();
  const copy = useRequestCopy(request);
  const [attempt, setAttempt] = useState(0);
  const { goalId } = request;

  useAnsweredUploadRead({
    answered,
    onUnreadable: (source) => {
      onUnreadable(source);
      router.refresh();
    },
    read: readUploadStatus,
  });

  return (
    <Suggestion
      answered={answered !== null}
      label={t("Your plan needs a document")}
      mark={<FileSearchIcon />}
    >
      <SuggestionLine>
        {answered ? (
          <SuggestionResult>
            {t("Thanks. We’re reading it now, and your plan will update in a few minutes.")}
          </SuggestionResult>
        ) : (
          <>
            <SuggestionSummary>{copy.summary}</SuggestionSummary>
            <SuggestionOpen>{t("Upload")}</SuggestionOpen>
          </>
        )}
      </SuggestionLine>

      {answered ? (
        <SuggestionContent statement>
          <SuggestionResult>
            {t("Thanks. We’re reading it now, and your plan will update in a few minutes.")}
          </SuggestionResult>
        </SuggestionContent>
      ) : (
        <UploadRequestCard
          key={attempt}
          onUnreadable={(source) => {
            onUnreadable(source);
            setAttempt((current) => current + 1);
          }}
          actions={{
            answer: async (source) => {
              const { onboardingMissions, outcome } = await answerUploadRequest({
                goalId,
                sourceIds: [source.id],
              });

              // The API leaves the page alone, so the page reads itself again to keep the ask answered.
              if (outcome === "answered") {
                onAnswered(source);
                router.refresh();
                playMissionDone(onboardingMissions);
              }

              return outcome;
            },
            // Not linked to the goal until it answers the ask: a removed chip leaves nothing.
            attach: {
              file: attachGoalFile,
              link: attachGoalLink,
              readStatus: readUploadStatus,
              text: attachGoalText,
            },
            dismiss: async () => {
              const dismissed = await dismissUploadRequestAction(goalId);

              if (dismissed) {
                onDismissed();
              }

              return dismissed;
            },
          }}
          language={request.language}
          request={request}
        />
      )}
    </Suggestion>
  );
}
