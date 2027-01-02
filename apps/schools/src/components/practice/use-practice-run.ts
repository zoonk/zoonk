import { changeOwnWork } from "@/lib/work/student-work-requests";
import { type FinishedLesson } from "@zoonk/core/schools/work/finish-lesson";
import { type StudyAnswerOutcome } from "@zoonk/learn/session/session-types";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useRef, useState } from "react";

const FAILED = { status: "failed" } as const;

type Sent = Omit<Parameters<typeof changeOwnWork<"answerPractice">>[1], "submissionId" | "workId">;

export type PracticeRun = {
  answer: (sent: Sent) => Promise<StudyAnswerOutcome>;
  /** False when it couldn't be saved. */
  finish: () => Promise<boolean>;
  /** Null until it's over. */
  finished: FinishedLesson | null;
};

/** One try at a practice, whoever draws its questions: it starts with the first answer, and each one is saved once. */
export function usePracticeRun({
  assignmentId,
  workId,
}: {
  assignmentId: string;
  /** Null before they start. */
  workId: string | null;
}): PracticeRun {
  const router = useRouter();
  const [finished, setFinished] = useState<FinishedLesson | null>(null);
  const work = useRef<{ id: string } | null>(workId ? { id: workId } : null);
  // The same answer sent again after a lost reply is saved once.
  const sent = useRef(new Map<string, string>());

  // Nothing saves anymore, and the page itself then asks who's here.
  const askToSignIn = (said: { status: string } | null) => {
    if (said?.status === "signedOut") {
      router.refresh();
    }
  };

  const start = async () => {
    if (!work.current) {
      const started = await changeOwnWork("startPractice", { assignmentId });
      askToSignIn(started);
      work.current = started?.status === "ready" ? { id: started.data.workId } : null;
    }

    return work.current;
  };

  return {
    answer: async ({ answer, durationMs, questionId }) => {
      const open = await start();

      if (!open) {
        return FAILED;
      }

      const said = `${questionId}:${JSON.stringify(answer)}`;
      const submissionId = sent.current.get(said) ?? crypto.randomUUID();
      sent.current.set(said, submissionId);

      const saved = await changeOwnWork("answerPractice", {
        answer,
        durationMs,
        questionId,
        submissionId,
        workId: open.id,
      });

      if (saved?.status !== "ready") {
        askToSignIn(saved);
        return FAILED;
      }

      const { feedback } = saved.data;
      return feedback ? { feedback, status: "answered" } : { status: "alreadyAnswered" };
    },
    finish: async () => {
      const open = await start();
      const ended = open && (await changeOwnWork("finishPractice", { workId: open.id }));

      if (ended?.status !== "ready" || !ended.data.finished) {
        askToSignIn(ended);
        return false;
      }

      setFinished(ended.data.finished);
      return true;
    },
    finished,
  };
}
