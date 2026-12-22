"use client";

import { trackEvent } from "@zoonk/core/analytics/client";
import { type ExplanationView } from "@zoonk/core/view-models/explain/explanation-contract";
import { type ExplainEnding } from "@zoonk/learn/explain/explain-ending";
import { ExplainDeeperLink, ExplainWaiting } from "@zoonk/learn/explain/explain-waiting";
import { hasStopped } from "@zoonk/learn/generation/generation-run";
import { useVisibleWait } from "@zoonk/learn/generation/use-visible-wait";
import { DeclinedGoal } from "@zoonk/learn/onboarding/entry/goal-outcomes";
import { OnboardingFrame } from "@zoonk/learn/onboarding/onboarding-frame";
import { FailedMoment } from "@zoonk/learn/session/failed-moment";
import { getLessonStoryBeats } from "@zoonk/learn/session/story/story-beats";
import { type TutorViewer } from "@zoonk/learner-web/components/learn/main-ask-tutor";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import {
  getCourseStartHref,
  getGoalStartHref,
} from "@zoonk/learner-web/lib/goals/goal-start-hrefs";
import { useWorkflowRun } from "@zoonk/learner-web/lib/workflow/use-workflow-run";
import { type LessonTutorWords } from "@zoonk/player/questions/tutor-suggestion-words";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { useExtracted } from "next-intl";
import {
  type ComponentProps,
  Suspense,
  startTransition,
  useEffect,
  useMemo,
  useState,
} from "react";
import { retryExplanationAction } from "./explain-actions";
import { LazyLessonPlayer } from "./lazy-lesson-player";
import { preloadLessonPlayer } from "./lesson-player-code";

type EndingSlots = NonNullable<ComponentProps<typeof LazyLessonPlayer>["endingSlots"]>;

/** The ending shows only after the lesson, so it loads while the lesson plays. */
const explainEnding = createOnDemand(() => import("@zoonk/learn/explain/explain-ending"));

function LoadedExplainEnding(props: ComponentProps<typeof ExplainEnding>) {
  const Ending = explainEnding.useRequiredModule().ExplainEnding;
  return <Ending {...props} />;
}

/** The course to go further is linked a few seconds after the explanation can be read. */
function GoFurtherRefresh() {
  const router = useRouter();

  useEffect(() => {
    router.refresh();
  }, [router]);

  return null;
}

function getHomeHref(explanation: ExplanationView) {
  return explanation.hasStudyGoal ? "/today" : "/start";
}

function toTopic(title: string): string {
  const topic = title.trim().replace(/[?!.]+$/u, "");
  const isAcronym = /^\p{Lu}{2}/u.test(topic);

  return isAcronym ? topic : topic.charAt(0).toLocaleLowerCase() + topic.slice(1);
}

function DeeperStart({ explanation }: { explanation: ExplanationView }) {
  const t = useExtracted();
  const { course } = explanation.goFurther;

  if (course) {
    return (
      <ExplainDeeperLink
        description={t("Build a plan for {course}", { course: course.title })}
        href={getCourseStartHref({ courseId: course.id })}
      />
    );
  }

  return (
    <ExplainDeeperLink
      description={t("Build a plan for the whole subject")}
      href={getGoalStartHref(
        t("I want to understand {topic} in depth", { topic: toTopic(explanation.title) }),
      )}
    />
  );
}

function createExplainEnding({
  buddy,
  explanation,
}: {
  buddy: TutorViewer["buddy"];
  explanation: ExplanationView;
}): EndingSlots {
  const { course } = explanation.goFurther;

  return {
    completion: (slot) => {
      if (slot.completion.status === "failed") {
        return <FailedMoment failures={slot.completion.failures} onRetry={slot.onRetry} />;
      }

      const answers = {
        correct: slot.correctCount,
        total: slot.correctCount + slot.incorrectCount,
      };

      // The page says what Done would, so the story's Done gives it its Brain Power and the rest follows.
      const beats = slot.completion.result
        ? getLessonStoryBeats({
            answers,
            lessonId: explanation.goalId,
            result: slot.completion.result,
          })
        : [];

      const done = beats.find((beat) => beat.kind === "done");

      return (
        <>
          {!course && <GoFurtherRefresh />}
          <Suspense>
            <LoadedExplainEnding
              buddy={buddy}
              deeper={<DeeperStart explanation={explanation} />}
              doneHref={getHomeHref(explanation)}
              explanation={explanation}
              questionHref={getGoalStartHref}
              result={{
                answered: answers.total,
                brainPower: done?.brainPower ?? 0,
                correct: answers.correct,
                earned: beats.filter((beat) => beat.kind !== "done"),
              }}
              saving={slot.completion.status === "saving"}
            />
          </Suspense>
        </>
      );
    },
    completionKeepsHeader: true,
    completionTitled: true,
  };
}

/** A question too harmful to explain says so in /start's words, and goes back to ask another. */
function DeclinedExplanation({ explanation }: { explanation: ExplanationView }) {
  const router = useRouter();

  return (
    <OnboardingFrame>
      <DeclinedGoal
        goal={explanation.question}
        onRetry={() => router.push(getHomeHref(explanation))}
      />
    </OnboardingFrame>
  );
}

/**
 * An old prefetched copy that still shows the wait follows the run, which reads the page again once
 * ready, or once it stopped: a stopped run may have declined the question.
 */
export function ExplainClient(props: ComponentProps<typeof ExplainRun>) {
  if (props.explanation.status === "declined") {
    return <DeclinedExplanation explanation={props.explanation} />;
  }

  return <ExplainRun {...props} />;
}

function ExplainRun({
  explanation,
  learnerId,
  soundsEnabled,
  tutor,
  tutorWords,
}: {
  explanation: ExplanationView;
  learnerId: string | null;
  soundsEnabled: boolean;
  tutor: TutorViewer;
  tutorWords?: LessonTutorWords;
}) {
  const router = useRouter();

  const endingSlots = useMemo(
    () => createExplainEnding({ buddy: tutor.buddy, explanation }),
    [explanation, tutor.buddy],
  );

  const routing = useMemo(
    () => ({ exit: getHomeHref(explanation), exitTo: null, nextLesson: null }),
    [explanation],
  );

  const [phase, setPhase] = useState<"outline" | "playing">(() =>
    explanation.lesson ? "playing" : "outline",
  );

  // The lesson goes by the question's title, as Today and the goal list name it.
  const lesson = useMemo(
    () => explanation.lesson && { ...explanation.lesson, title: explanation.title },
    [explanation.lesson, explanation.title],
  );

  const isWaiting = !lesson || phase === "outline";

  useVisibleWait({
    contentKind: "explanation",
    enabled: isWaiting,
    goalId: explanation.goalId,
    surface: "explanation",
    track: trackEvent,
  });

  useEffect(() => {
    if (isWaiting) {
      preloadLessonPlayer();
    }

    void explainEnding.load();
  }, [isWaiting]);

  const progress = useWorkflowRun({
    generationId: explanation.generationId,
    kind: "explanation",
    onReady: () => {
      if (!explanation.lesson) {
        router.refresh();
      }
    },
    restart: () => retryExplanationAction(explanation.goalId),
  });

  const stopped = hasStopped(progress);

  useEffect(() => {
    if (stopped) {
      router.refresh();
    }
  }, [router, stopped]);

  if (isWaiting) {
    return (
      <ExplainWaiting
        closeHref={getHomeHref(explanation)}
        deeper={<DeeperStart explanation={explanation} />}
        explanation={explanation}
        onCheck={() => router.refresh()}
        onRetry={() => retryExplanationAction(explanation.goalId)}
        // A transition keeps the outline on screen until the player's code is in.
        onStart={() => startTransition(() => setPhase("playing"))}
        progress={progress}
      />
    );
  }

  return (
    <LazyLessonPlayer
      endingSlots={endingSlots}
      firstAnswer={null}
      learnerId={learnerId}
      lesson={lesson}
      outline
      routing={routing}
      soundsEnabled={soundsEnabled}
      studySessionId={null}
      tutor={tutor}
      tutorWords={tutorWords}
    />
  );
}
