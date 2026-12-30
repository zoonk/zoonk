import { type ReadyLessonsPage } from "@zoonk/core/catalog/ready-lesson-contract";
import { type getLessonWaitingState } from "@zoonk/core/lookahead/get-lesson-waiting-state";
import { LazyReadyLessons } from "../components/learn/lazy-ready-lessons";
import { LearnerProvider } from "../components/learn/learner-provider";
import { LazyLessonWaiting } from "./lazy-lesson-states";

type LessonOutline = { description: string; id: string; title: string };

export function LessonWaitingView({
  goalId,
  inSession,
  lesson,
  origin,
  readyLessons,
  waiting,
}: {
  goalId: string | null;
  inSession: boolean;
  lesson: LessonOutline;
  origin: string | null;
  readyLessons: ReadyLessonsPage;
  waiting: Awaited<ReturnType<typeof getLessonWaitingState>> | null;
}) {
  const state = waiting?.status === "ready" ? waiting.state : null;

  return (
    <LearnerProvider>
      <LazyReadyLessons firstPage={readyLessons} origin={goalId ? { goalId } : "/start"}>
        <LazyLessonWaiting
          goalId={goalId}
          alternative={state?.alternative ?? null}
          exitHref={inSession ? "/learn" : (origin ?? "/")}
          lesson={lesson}
          saved={state?.status ?? null}
          setAside={state?.setAside ?? false}
        />
      </LazyReadyLessons>
    </LearnerProvider>
  );
}
