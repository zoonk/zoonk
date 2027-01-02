"use client";

import { SchoolLink } from "@/components/app/school-link";
import { withOwnVoice } from "@/lib/lesson/own-voice";
import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { type GivenLessonRun } from "@zoonk/core/schools/work/start-lesson";
import {
  LessonPlayerProvider,
  type LessonPlayerProviderProps,
} from "@zoonk/player/lesson/lesson-player-provider";
import { LessonPlayerShell } from "@zoonk/player/lesson/lesson-player-shell";
import { type LessonPlayerRoutes } from "@zoonk/player/lesson/lesson-player-types";
import { useMemo } from "react";

const CALM = { showsStreak: false };

/** The shared player as a school shows it. Every way out is `exit`: the rest of its routes are never shown. */
export function SchoolLessonVisit({
  adapters,
  completion,
  exit,
  headerEnd,
  learnerId,
  lesson,
  renderHeaderItem,
  renderSettingItem,
  reportMenuItem,
  run,
}: Pick<LessonPlayerProviderProps, "adapters"> &
  Pick<
    NonNullable<LessonPlayerProviderProps["slots"]>,
    "completion" | "headerEnd" | "renderHeaderItem" | "renderSettingItem" | "reportMenuItem"
  > & {
    exit: LessonPlayerRoutes["exit"];
    learnerId: string;
    lesson: PlayableLibraryLesson;
    run: GivenLessonRun | null;
  }) {
  const routes = useMemo<LessonPlayerRoutes>(
    () => ({
      exit,
      exitTo: null,
      mistakes: exit,
      nextLesson: null,
      seePlan: () => exit,
      signUp: exit,
    }),
    [exit],
  );

  const slots = useMemo<LessonPlayerProviderProps["slots"]>(
    () => ({
      completion,
      completionKeepsHeader: true,
      completionTitled: true,
      headerEnd,
      renderHeaderItem,
      renderSettingItem,
      reportMenuItem,
    }),
    [completion, headerEnd, renderHeaderItem, renderSettingItem, reportMenuItem],
  );

  const own = useMemo(
    () => withOwnVoice({ adapters, steps: lesson.steps }),
    [adapters, lesson.steps],
  );

  return (
    <LessonPlayerProvider
      adapters={own}
      lesson={lesson}
      linkComponent={SchoolLink}
      optionalStepIds={run?.optionalStepIds}
      outline
      place={run?.place}
      resume={run?.answers}
      routes={routes}
      rules={CALM}
      slots={slots}
      soundsEnabled
      viewer={{ learnerId }}
    >
      <LessonPlayerShell />
    </LessonPlayerProvider>
  );
}
