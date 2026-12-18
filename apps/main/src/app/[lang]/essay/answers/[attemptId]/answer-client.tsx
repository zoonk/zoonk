"use client";

import { useRouter } from "@/i18n/navigation";
import {
  saveWritingDraftFromBrowser,
  startWritingFromBrowser,
} from "@/lib/essays/writing-requests";
import { type RewriteAnswer, WritingAnswerScreen } from "@zoonk/learn/writing/writing-answer";
import { keepDraftText } from "@zoonk/learn/writing/writing-draft-choice";

type Answer = React.ComponentProps<typeof WritingAnswerScreen>["answer"];

/**
 * A rewrite opens on its block with this answer's text in the field, or the edits this device kept
 * after it was sent. A rewrite already begun keeps its own draft: the save that starts it finds a
 * newer one and changes nothing, and kept edits then ask which of the two to keep.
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

  /** From this answer, or from the newer one another device rewrote it into since. */
  const rewrite = async (
    block: string,
    unsent: string | null,
    from?: { attemptId: string; text: string },
  ): Promise<RewriteAnswer> => {
    const base = from ?? { attemptId, text };

    const started = await startWritingFromBrowser({
      blockId: block,
      previousAttemptId: base.attemptId,
    });

    if (started !== "notWriting" && started.status === "moved" && !from) {
      return rewrite(block, unsent, started.latest);
    }

    if (started === "notWriting" || started.status !== "ready") {
      return started !== "notWriting" &&
        (started.status === "limitReached" || started.status === "signUpRequired")
        ? started.status
        : "failed";
    }

    const { admissionId } = started;

    const saved = await saveWritingDraftFromBrowser({
      blockId: block,
      draft: { admissionId, revision: 0, text: unsent ?? base.text },
      keepalive: false,
    });

    if (saved.status === "failed") {
      return "failed";
    }

    if (saved.status === "conflict" && unsent !== null) {
      keepDraftText(block, { admissionId, base: 0, text: unsent });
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
