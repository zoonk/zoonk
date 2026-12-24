"use client";

import { TeamsLink } from "@/components/app/teams-link";
import { getGivenPath } from "@/lib/learn-paths";
import { type FinishedLesson } from "@zoonk/core/teams/lessons/finish-lesson";
import { type seeLesson } from "@zoonk/core/teams/lessons/see-lesson";
import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import {
  LessonPlayerProvider,
  type LessonPlayerProviderProps,
} from "@zoonk/player/lesson/lesson-player-provider";
import { LessonPlayerShell } from "@zoonk/player/lesson/lesson-player-shell";
import { type LessonPlayerRoutes } from "@zoonk/player/lesson/lesson-player-types";
import { VisitChoicesProvider } from "@zoonk/player/preview/visit-choices";
import { useExtracted } from "next-intl";
import { useMemo, useState } from "react";
import { type z } from "zod";
import { renderLessonEnd } from "./lesson-end";
import { createLessonAdapters } from "./lesson-requests";

type SeenLesson = z.output<typeof seeLesson.output>;

export type GivenLessonProps = SeenLesson & { company: string; situationId: string | null };

/** Every way out leads back to this course. The rest of these are never shown. */
function getRoutes(course: string): LessonPlayerRoutes {
  return {
    exit: course,
    exitTo: null,
    mistakes: course,
    nextLesson: null,
    seePlan: () => course,
    signUp: course,
  };
}

function GivenLesson({
  company,
  courseTitle,
  givenId,
  learnerId,
  lesson,
  round,
  run,
  situationId,
  version,
}: GivenLessonProps) {
  const t = useExtracted();
  const { refresh } = useRouter();
  const [finished, setFinished] = useState<FinishedLesson | null>(null);

  const adapters = useMemo(
    () =>
      createLessonAdapters({
        at: { company, givenId, learnerId, lessonId: lesson.id, round, version },
        onEnd: setFinished,
      }),
    [company, givenId, learnerId, lesson.id, round, version],
  );

  const routes = useMemo(() => getRoutes(getGivenPath(company, givenId)), [company, givenId]);

  const uncheckedReason = t({
    description:
      "Under an answer in somebody's own words that nothing checked, beside the lesson's own answer.",
    message: "Compare it with this one",
  });

  const slots = useMemo<LessonPlayerProviderProps["slots"]>(
    () => ({
      completion: ({ completion, onRetry }) =>
        renderLessonEnd({
          completion,
          finished,
          onRetry,
          // The next go is another round, which the page reads and opens clean.
          onTryAgain: () => refresh(),
          place: { company, courseTitle, givenId, lessonTitle: lesson.title, situationId },
        }),
      completionKeepsHeader: true,
      completionTitled: true,
      uncheckedReason,
    }),
    [company, courseTitle, finished, givenId, lesson.title, refresh, situationId, uncheckedReason],
  );

  return (
    <LessonPlayerProvider
      adapters={adapters}
      lesson={lesson}
      linkComponent={TeamsLink}
      optionalStepIds={run?.optionalStepIds}
      outline
      place={run?.place}
      resume={run?.answers}
      routes={routes}
      showsStreak={false}
      slots={slots}
      soundsEnabled
      viewer={{ learnerId: `${learnerId}:${givenId}:${round}` }}
    >
      <LessonPlayerShell />
    </LessonPlayerProvider>
  );
}

/** The shared player for a lesson a company gave. What somebody can't do now, such as listen, lasts one visit. */
export function GivenLessonPlayer(props: GivenLessonProps) {
  const { bfcacheId } = useRouter();

  return (
    <VisitChoicesProvider>
      <SpeechPlayerProvider voice={null}>
        <GivenLesson key={`${props.givenId}:${props.round}:${bfcacheId}`} {...props} />
      </SpeechPlayerProvider>
    </VisitChoicesProvider>
  );
}
