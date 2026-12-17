import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { TryLessons } from "@/components/learn/try-lessons";
import { type LessonRequest } from "@/lib/lessons/use-lesson-writing";
import { type SampleLesson } from "@zoonk/core/catalog/sample-lesson-contract";
import { type getLessonWaitingState } from "@zoonk/core/lookahead/get-lesson-waiting-state";
import { LazyLessonWaiting } from "./lazy-lesson-states";

type LessonOutline = { description: string; id: string; title: string };

export function LessonWaitingView({
  goalId,
  initialRequest,
  inSession,
  lesson,
  origin,
  sampleLessons,
  waiting,
}: {
  goalId: string | null;
  initialRequest: LessonRequest;
  inSession: boolean;
  lesson: LessonOutline;
  origin: string | null;
  /** To play while the goal's own first lesson is written; none while any other lesson is. */
  sampleLessons: SampleLesson[];
  waiting: Awaited<ReturnType<typeof getLessonWaitingState>> | null;
}) {
  const state = waiting?.status === "ready" ? waiting.state : null;

  // A set-aside lesson is never written again, whatever run or answer the link names.
  const request: LessonRequest = state?.setAside ? { status: "setAside" } : initialRequest;

  return (
    <MainLearnProvider>
      <TryLessons lessons={sampleLessons} origin={goalId ? { goalId } : "/start"}>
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
      </TryLessons>
    </MainLearnProvider>
  );
}
