"use client";

import { type GoalUploadRequest } from "@zoonk/core/library/sources/goal-upload-request";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { ChangeSaveError } from "../_components/save-error";
import {
  SuggestionAction,
  SuggestionActions,
  SuggestionContent,
  SuggestionDescription,
  SuggestionHeader,
  SuggestionSaveError,
} from "../_components/suggestion";
import { useNoWordsHint } from "../onboarding/entry/attached-chips";
import { useFollowReading } from "../onboarding/entry/use-follow-reading";
import { type AttachedSource, type GoalAttachActions } from "../onboarding/onboarding-actions";
import { MaterialField, useMaterialDraft } from "./request-material-box";

/**
 * `alreadyRead`: research read these uploads for an earlier ask, so it needs a different one.
 * `unreadable`: nothing on the upload could be read, so the ask stays open.
 */
export type UploadAnswer = "alreadyRead" | "answered" | "failed" | "unreadable";

export type UploadRequestView = Pick<GoalUploadRequest, "examDocument" | "goalKind" | "reason"> & {
  /** The upload that answered this ask last, when nothing on it could be read. */
  unreadableUpload?: { title: string } | null;
};

type UploadRequestActions = {
  answer: (source: AttachedSource) => Promise<UploadAnswer>;
  attach: GoalAttachActions;
  dismiss: () => Promise<boolean>;
};

type Failure = Exclude<UploadAnswer, "answered" | "unreadable">;

type Unreadable = Pick<AttachedSource, "title">;

/**
 * Follows an answered upload until its read settles; `onUnreadable` once nothing on it could be read.
 * A read that failed is owed again when the same file answers again, so each answer is followed.
 */
export function useAnsweredUploadRead({
  answered,
  onUnreadable,
  read,
}: {
  answered: AttachedSource | null;
  onUnreadable: (source: AttachedSource) => void;
  read: GoalAttachActions["readStatus"];
}) {
  const [settledAnswer, setSettledAnswer] = useState<AttachedSource | null>(null);
  const following = answered && answered !== settledAnswer ? [answered] : [];

  useFollowReading({
    onSettled: (settled) => {
      const answeredRead = settled.find((item) => item.id === answered?.id);

      if (!answered || !answeredRead) {
        return;
      }

      setSettledAnswer(answered);

      if (answeredRead.readStatus === "unreadable") {
        onUnreadable(answered);
      }
    },
    read,
    sources: following,
  });
}

/** `summary` is the one line that stands for the request; it says when the last upload couldn't be read. */
export function useRequestCopy(request: UploadRequestView) {
  const noWordsHint = useNoWordsHint();
  const copy = useAskCopy(request);
  const hint = request.unreadableUpload ? noWordsHint([request.unreadableUpload]) : null;

  return { ...copy, summary: hint ?? copy.title };
}

function useAskCopy({
  examDocument: document,
  goalKind,
  reason,
}: Pick<GoalUploadRequest, "examDocument" | "goalKind" | "reason">) {
  const t = useExtracted();

  if (reason === "classMaterial") {
    return {
      action: t("Upload your material"),
      body: t(
        "Your teacher's test isn't published anywhere. Upload the slides, notes or list of topics so your plan follows your class.",
      ),
      title: t("Add your class material"),
    };
  }

  if (goalKind !== "exam") {
    return {
      action: t("Upload a document"),
      body: t("Upload the official text or guide you study from so your lessons follow it."),
      title: t("We couldn't find the official source"),
    };
  }

  const action = t(
    "{document, select, notice {Upload the notice} other {Upload the official guide}}",
    { document },
  );

  const body = t(
    "{document, select, notice {Upload the official notice so your plan follows the real exam.} other {Upload the official guide so your plan follows the real exam.}}",
    { document },
  );

  if (reason === "unverified") {
    return { action, body, title: t("We couldn't confirm your exam's details") };
  }

  return {
    action,
    body,
    title: t(
      "{document, select, notice {We couldn't find the official notice} other {We couldn't find the official guide}}",
      { document },
    ),
  };
}

/** The ask's words, what went wrong with the last upload, then the ways to answer it, all on one edge. */
export function UploadRequestCard({
  actions,
  language,
  request,
}: {
  actions: UploadRequestActions;
  language: string;
  request: UploadRequestView;
}) {
  const [unreadable, setUnreadable] = useState<Unreadable | null>(request.unreadableUpload ?? null);
  const [attempt, setAttempt] = useState(0);

  return (
    <UploadForm
      key={attempt}
      actions={actions}
      language={language}
      request={request}
      unreadable={unreadable}
      onUnreadable={(source) => {
        setUnreadable(source);
        setAttempt((current) => current + 1);
      }}
    />
  );
}

function UploadForm({
  actions,
  language,
  request,
  unreadable,
  onUnreadable,
}: React.ComponentProps<typeof UploadRequestCard> & {
  unreadable: Unreadable | null;
  onUnreadable: (source: Unreadable) => void;
}) {
  const draft = useMaterialDraft({ attach: actions.attach, language });
  const t = useExtracted();
  const copy = useRequestCopy(request);
  const noWordsHint = useNoWordsHint();
  const [failure, setFailure] = useState<Failure | null>(null);
  const [isPending, startTransition] = useTransition();
  const hint = unreadable ? noWordsHint([unreadable]) : null;

  const dismiss = () =>
    startTransition(async () => {
      setFailure(null);

      if (!(await actions.dismiss().catch(() => false))) {
        setFailure("failed");
      }
    });

  const attached = (source: AttachedSource) =>
    startTransition(async () => {
      setFailure(null);

      const outcome =
        source.readStatus === "unreadable"
          ? "unreadable"
          : await actions.answer(source).catch((): UploadAnswer => "failed");

      if (outcome === "unreadable") {
        onUnreadable(source);
      } else if (outcome !== "answered") {
        setFailure(outcome);
      }
    });

  return (
    <SuggestionContent>
      <SuggestionHeader>{copy.title}</SuggestionHeader>

      {hint && (
        <SuggestionDescription className="text-destructive-text" role="alert">
          {hint}
        </SuggestionDescription>
      )}

      <MaterialField
        action={copy.action}
        draft={draft}
        busy={isPending}
        instructions={<SuggestionDescription>{copy.body}</SuggestionDescription>}
        onReady={([source]) => attached(source)}
      />

      <SuggestionActions>
        <SuggestionAction
          onClick={dismiss}
          disabled={draft.sending}
          busy={isPending}
          variant="outline"
        >
          {t("Not now")}
        </SuggestionAction>
      </SuggestionActions>
      {failure === "alreadyRead" && (
        <ChangeSaveError expected>
          {t("We already read this document. Upload a different one.")}
        </ChangeSaveError>
      )}

      {failure === "failed" && <SuggestionSaveError />}
    </SuggestionContent>
  );
}
