"use client";

import { FreshVisit } from "@/components/app/fresh-visit";
import { ItsWrongSheet, renderItsWrongItem } from "@/components/notes/its-wrong";
import { getGivenPath } from "@/lib/learn-paths";
import { type FinishedLesson } from "@zoonk/core/teams/lessons/finish-lesson";
import { type seeLesson } from "@zoonk/core/teams/lessons/see-lesson";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { type LessonEndSlotProps } from "@zoonk/player/lesson/lesson-player-context";
import { useMemo, useState } from "react";
import { type z } from "zod";
import { renderLessonEnd } from "./lesson-end";
import { createLessonAdapters } from "./lesson-requests";
import { TeamsPlayer } from "./teams-player";
import { useLessonHelp } from "./use-lesson-help";

type GivenLessonProps = z.output<typeof seeLesson.output> & { company: string };

function GivenLesson({
  company,
  courseTitle,
  givenId,
  isHelpOn,
  isStrict,
  learnerId,
  lesson,
  round,
  run,
  saved,
  situationId,
  version,
}: GivenLessonProps) {
  const { refresh } = useRouter();
  const [finished, setFinished] = useState<FinishedLesson | null>(null);
  const [wrongStepId, setWrongStepId] = useState<string | null>(null);

  const lastStepId = lesson.steps.at(-1)?.id;

  const adapters = useMemo(
    () =>
      createLessonAdapters({
        at: { company, givenId, learnerId, lessonId: lesson.id, round, version },
        lastStepId,
        onEnd: setFinished,
        saved,
      }),
    [company, givenId, lastStepId, learnerId, lesson.id, round, saved, version],
  );

  const tutor = useLessonHelp({ company, givenId, isOn: isHelpOn, lessonId: lesson.id, version });

  const slots = useMemo(
    () => ({
      completion: ({ completion, onRetry }: LessonEndSlotProps) =>
        renderLessonEnd({
          completion,
          finished,
          onRetry,
          // The next go is another round, which the page reads and opens clean.
          onTryAgain: () => refresh(),
          place: {
            company,
            courseTitle,
            givenId,
            lessonId: lesson.id,
            lessonTitle: lesson.title,
            situationId,
          },
        }),
      reportMenuItem: renderItsWrongItem(setWrongStepId),
    }),
    [company, courseTitle, finished, givenId, lesson.id, lesson.title, refresh, situationId],
  );

  return (
    <>
      <TeamsPlayer
        adapters={adapters}
        asksEverything={isStrict}
        exit={getGivenPath(company, givenId)}
        lesson={lesson}
        optionalStepIds={run?.optionalStepIds}
        outline
        place={run?.place}
        resume={run?.answers}
        saved={saved}
        slots={slots}
        tutor={tutor}
        viewer={{ learnerId: `${learnerId}:${givenId}:${round}` }}
      />
      {wrongStepId && (
        <ItsWrongSheet
          company={company}
          givenId={givenId}
          lessonId={lesson.id}
          onClose={() => setWrongStepId(null)}
          stepId={wrongStepId}
        />
      )}
    </>
  );
}

export function GivenLessonPlayer(props: GivenLessonProps) {
  return (
    <FreshVisit>
      <GivenLesson key={`${props.givenId}:${props.round}`} {...props} />
    </FreshVisit>
  );
}
