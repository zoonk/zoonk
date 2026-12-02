"use client";

import { type TutorViewer } from "@/components/learn/main-ask-tutor";
import { useRouter } from "@/i18n/navigation";
import { getCourseStartHref, getGoalStartHref } from "@/lib/public/public-hrefs";
import { useWorkflowRun } from "@/lib/workflow/use-workflow-run";
import { trackEvent } from "@zoonk/core/analytics/client";
import { type LessonTutorSuggestion } from "@zoonk/core/lesson-questions/contract";
import { type ExplanationView } from "@zoonk/core/view-models/explain/explanation-contract";
import { ExplainEnding } from "@zoonk/learn/explain/explain-ending";
import { ExplainDeeperLink, ExplainWaiting } from "@zoonk/learn/explain/explain-waiting";
import { useVisibleWait } from "@zoonk/learn/generation/use-visible-wait";
import { FailedMoment } from "@zoonk/learn/session/failed-moment";
import { getLessonCelebration } from "@zoonk/learn/session/lesson-celebration";
import { useExtracted } from "next-intl";
import { type ComponentProps, startTransition, useEffect, useMemo, useState } from "react";
import { retryExplanationAction } from "./explain-actions";
import { LazyLessonPlayer } from "./lazy-lesson-player";
import { preloadLessonPlayer } from "./lesson-player-code";

type EndingSlots = NonNullable<ComponentProps<typeof LazyLessonPlayer>["endingSlots"]>;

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
    completion: (slot) =>
      slot.completion.status === "failed" ? (
        <FailedMoment failures={slot.completion.failures} onRetry={slot.onRetry} />
      ) : (
        <>
          {!course && <GoFurtherRefresh />}
          <ExplainEnding
            buddy={buddy}
            deeper={<DeeperStart explanation={explanation} />}
            doneHref={getHomeHref(explanation)}
            explanation={explanation}
            questionHref={getGoalStartHref}
            result={{
              answered: slot.correctCount + slot.incorrectCount,
              celebration: slot.completion.result
                ? getLessonCelebration(slot.completion.result)
                : null,
              correct: slot.correctCount,
            }}
            saving={slot.completion.status === "saving"}
          />
        </>
      ),
    completionKeepsHeader: true,
    completionTitled: true,
  };
}

/** An old prefetched copy that still shows the wait follows the run, which reads the page again once ready. */
export function ExplainClient({
  explanation,
  learnerId,
  soundsEnabled,
  tutor,
  tutorSuggestions,
}: {
  explanation: ExplanationView;
  learnerId: string | null;
  soundsEnabled: boolean;
  tutor: TutorViewer;
  tutorSuggestions: readonly LessonTutorSuggestion[];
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
      tutorSuggestions={tutorSuggestions}
    />
  );
}
