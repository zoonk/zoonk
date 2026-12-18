import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { ReadyLessons } from "@/components/learn/ready-lessons";
import { type LessonRequest } from "@/lib/lessons/use-lesson-writing";
import { type ReadyLessonsPage } from "@zoonk/core/catalog/ready-lesson-contract";
import { type getLessonWaitingState } from "@zoonk/core/lookahead/get-lesson-waiting-state";
import { LazyLessonWaiting } from "./lazy-lesson-states";

type LessonOutline = { description: string; id: string; title: string };

export function LessonWaitingView({
  goalId,
  initialRequest,
  inSession,
  lesson,
  origin,
  readyLessons,
  waiting,
}: {
  goalId: string | null;
  initialRequest: LessonRequest;
  inSession: boolean;
  lesson: LessonOutline;
  origin: string | null;
  readyLessons: ReadyLessonsPage;
  waiting: Awaited<ReturnType<typeof getLessonWaitingState>> | null;
}) {
  const state = waiting?.status === "ready" ? waiting.state : null;

  // A set-aside lesson is never written again, whatever run or answer the link names.
  const request: LessonRequest = state?.setAside ? { status: "setAside" } : initialRequest;

  return (
    <MainLearnProvider>
      <ReadyLessons firstPage={readyLessons} origin={goalId ? { goalId } : "/start"}>
        <LazyLessonWaiting
          goalId={goalId}
          alternative={state?.alternative ?? null}
          exitHref={inSession ? "/today" : (origin ?? "/")}
          initialRequest={request}
          key={request.status === "writing" ? request.generationId : request.status}
          kind={state?.kind ?? "lesson"}
          lesson={lesson}
          saved={state?.status ?? null}
        />
      </ReadyLessons>
    </MainLearnProvider>
  );
}
