"use client";

import { useRouter } from "@/i18n/navigation";
import {
  saveWritingDraftFromBrowser,
  startWritingFromBrowser,
} from "@/lib/essays/writing-requests";
import { type RewriteAnswer, WritingAnswerScreen } from "@zoonk/learn/writing/writing-answer";

type Answer = React.ComponentProps<typeof WritingAnswerScreen>["answer"];

/**
 * A rewrite opens on its block with this answer's text in the field. A rewrite already begun keeps
 * its own draft: the save that starts it finds a newer one and changes nothing.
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

  const rewrite = async (block: string): Promise<RewriteAnswer> => {
    const started = await startWritingFromBrowser({ blockId: block, previousAttemptId: attemptId });

    if (started === "notWriting" || started.status !== "ready") {
      return started !== "notWriting" &&
        (started.status === "limitReached" || started.status === "signUpRequired")
        ? started.status
        : "failed";
    }

    const saved = await saveWritingDraftFromBrowser({
      blockId: block,
      draft: { admissionId: started.admissionId, revision: 0, text },
      keepalive: false,
    });

    if (saved.status === "failed") {
      return "failed";
    }

    router.push(`/essay/${block}`);
    return "ready";
  };

  return (
    <WritingAnswerScreen
      answer={answer}
      answersHref={answersHref}
      exitHref="/plan"
      rewrite={blockId ? () => rewrite(blockId) : undefined}
    />
  );
}
