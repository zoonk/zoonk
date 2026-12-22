"use client";

import { type RewriteAnswer, WritingAnswerScreen } from "@zoonk/learn/writing/writing-answer";
import { type UnsentEdit, keepDraftText } from "@zoonk/learn/writing/writing-draft-choice";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import {
  saveWritingDraftFromBrowser,
  startWritingFromBrowser,
} from "@zoonk/learner-web/lib/essays/writing-requests";

type Answer = React.ComponentProps<typeof WritingAnswerScreen>["answer"];

/**
 * A rewrite opens on its block with this answer's text in the field, or the edits this device kept
 * after it was graded. Edits kept from an earlier answer, and a rewrite already begun elsewhere, stay
 * this device's copy over what's saved, so the block asks which of the two to keep. When another
 * device rewrote this answer and had it graded since, nothing starts: that newer answer opens.
 */
export function AnswerClient({
  answer,
  answersHref,
}: {
  answer: Answer;
  answersHref: string | null;
}) {
  const router = useRouter();
  const { attemptId, blockId, text } = answer;

  const rewrite = async (block: string, unsent: UnsentEdit | null): Promise<RewriteAnswer> => {
    const started = await startWritingFromBrowser({ blockId: block, previousAttemptId: attemptId });

    if (started === "notWriting") {
      return "failed";
    }

    if (started.status === "moved") {
      router.replace(`/essay/answers/${started.latest.attemptId}`);
      return "ready";
    }

    if (started.status !== "ready") {
      return started.status === "limitReached" || started.status === "signUpRequired"
        ? started.status
        : "failed";
    }

    const { admissionId } = started;
    const editsOfThis = unsent?.over === attemptId ? unsent.text : null;

    const saved = await saveWritingDraftFromBrowser({
      blockId: block,
      draft: { admissionId, revision: 0, text: editsOfThis ?? text },
      keepalive: false,
    });

    // Closed: the rewrite this joined was graded elsewhere before the save, so there's nothing to open.
    if (saved.status === "failed" || saved.status === "closed") {
      return "failed";
    }

    // Edits of an earlier answer stay as they were kept, so the block asks until the learner picks.
    if (editsOfThis !== null) {
      keepDraftText(block, {
        admissionId,
        base: saved.status === "saved" ? saved.draft.revision : 0,
        text: editsOfThis,
      });
    }

    router.push(`/essay/${block}`);
    return "ready";
  };

  return (
    <WritingAnswerScreen
      answer={answer}
      answersHref={answersHref}
      exitHref="/plan"
      rewrite={blockId ? (unsent) => rewrite(blockId, unsent) : undefined}
    />
  );
}
