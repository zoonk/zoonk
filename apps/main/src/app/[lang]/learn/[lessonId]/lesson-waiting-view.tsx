import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { type LessonRequest } from "@/lib/lessons/use-lesson-writing";
import { type WarmUpDeck } from "@zoonk/core/library/warm-ups/warm-up-contract";
import { type getLessonWaitingState } from "@zoonk/core/lookahead/get-lesson-waiting-state";
import { LessonWaiting } from "./lesson-waiting";

type LessonOutline = { description: string; estimatedMinutes: number; id: string; title: string };

export function LessonWaitingView({
  goalId,
  initialRequest,
  inSession,
  lesson,
  origin,
  waiting,
  warmUp,
}: {
  goalId: string | null;
  initialRequest: LessonRequest;
  inSession: boolean;
  lesson: LessonOutline;
  origin: string | null;
  waiting: Awaited<ReturnType<typeof getLessonWaitingState>> | null;
  warmUp: WarmUpDeck | null;
}) {
  const state = waiting?.status === "ready" ? waiting.state : null;

  // A set-aside lesson is never written again, whatever run or answer the link names.
  const request: LessonRequest = state?.setAside ? { status: "setAside" } : initialRequest;

  return (
    <MainLearnProvider>
      <LessonWaiting
        goalId={goalId}
        alternative={state?.alternative ?? null}
        exitHref={inSession ? "/today" : (origin ?? "/")}
        initialRequest={request}
        key={request.status === "writing" ? request.generationId : request.status}
        kind={state?.kind ?? "lesson"}
        lesson={lesson}
        saved={state?.status ?? null}
        warmUp={warmUp}
      />
    </MainLearnProvider>
  );
}
