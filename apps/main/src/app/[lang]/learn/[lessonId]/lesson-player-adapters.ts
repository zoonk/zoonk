import { setSoundsEnabledAction } from "@/app/[lang]/(app)/(settings)/settings/appearance/actions";
import { setLessonOrderAction } from "@/app/[lang]/(app)/(settings)/settings/how-you-learn/actions";
import { postFromBrowser } from "@/lib/api/browser-api";
import { requestCodeRun } from "@/lib/code-runs/code-run-request";
import { postToApp } from "@/lib/http/post-to-app";
import { setReadingScriptAction } from "@/lib/language/reading-script-action";
import { sendLessonClock } from "@/lib/lessons/lesson-clock-request";
import {
  getExampleLine,
  requestActivityHint,
  requestAnswerExplanation,
  requestExampleLine,
} from "@/lib/lessons/lesson-help-requests";
import { STUDY_SESSION_PARAM } from "@/lib/lessons/lesson-player-params";
import { checkLessonStep } from "@/lib/lessons/lesson-step-check";
import { saveLessonIn } from "@/lib/saved-lessons/save-lesson";
import { type LessonOpening } from "@/lib/session/lesson-opening";
import { requestSpokenGrade } from "@/lib/speech/spoken-answer-request";
import { SPOKEN_TAKE_REQUESTS } from "@/lib/speech/spoken-take-requests";
import { type LessonPlaceOutcome } from "@zoonk/core/lesson-player/update-lesson-place";
import { type Presentation } from "@zoonk/core/library/presentations/contract";
import { type LessonPlayerAdapters } from "@zoonk/player/lesson/lesson-player-types";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { completeLibraryLessonAction, getLessonPicturesAction } from "./lesson-player-actions";
import { type LessonStartDestination, startLibraryLesson } from "./start-library-lesson";

/**
 * The address opened a stop of the goal's path. Once it's started the address names its session, so a
 * reload goes on with the lesson, or reads its story back after it's finished, whatever set is open.
 */
function keepStudySession({
  opening,
  sessionId,
}: {
  opening: LessonOpening;
  sessionId: string | null;
}) {
  if (opening && sessionId) {
    history.replaceState(null, "", `${location.pathname}?${STUDY_SESSION_PARAM}=${sessionId}`);
  }
}

export function createAdapters({
  presentation,
  goalId,
  learnerId,
  lessonId,
  orderGoalId,
  startsForGoalId,
  studySessionId,
  opening,
  onOpened,
  targetLanguage,
}: {
  presentation?: Presentation | null;
  /** The active goal: a lesson is saved from one, so without it the player has no bookmark. */
  goalId: string | null;
  /** The goal whose lesson order this lesson plays in; without it, a switch holds for this lesson. */
  orderGoalId: string | null;
  opening: LessonOpening;
  onOpened: (destination: LessonStartDestination) => void;
  learnerId: string | null;
  lessonId: string;
  startsForGoalId: string | null;
  studySessionId: string | null;
  targetLanguage: string | null;
}): LessonPlayerAdapters {
  const visit = { sessionId: studySessionId };

  return {
    ...(goalId &&
      presentation && {
        presentation: {
          change: async (body) => {
            const response = await postFromBrowser({
              body,
              path: `/v1/goals/${encodeURIComponent(goalId)}/lessons/${encodeURIComponent(lessonId)}/presentation`,
            });

            if (!response?.ok) {
              return null;
            }

            const { presentationSchema } =
              await import("@zoonk/core/library/presentations/contract");

            return presentationSchema.safeParse(await response.json()).data ?? null;
          },
          view: presentation,
        },
      }),
    checkStep: checkLessonStep,
    completeLesson: (input) =>
      completeLibraryLessonAction({
        ...input,
        lessonId,
        supportsTimelineDates: true,
        timeZone: getLocalTimeZone(),
      }),
    explainAnswer: requestAnswerExplanation,
    getExampleLine,
    getLessonPictures: (stepIds) => getLessonPicturesAction(lessonId, stepIds),
    gradeSpokenAnswer: (input) => requestSpokenGrade({ ...input, studySessionId: visit.sessionId }),
    hint: requestActivityHint,
    requestExampleLine,
    runCode: requestCodeRun,
    ...(goalId && { saveLesson: saveLessonIn(goalId) }),
    ...(orderGoalId && {
      saveLessonOrder: (order) => setLessonOrderAction({ goalId: orderGoalId, order }),
    }),
    ...(learnerId && { saveSounds: setSoundsEnabledAction }),
    ...(learnerId &&
      targetLanguage && {
        setReadingScript: (script) => setReadingScriptAction(targetLanguage, script),
      }),
    spokenTakes: SPOKEN_TAKE_REQUESTS,
    startLesson: (input) =>
      startLibraryLesson({
        goalId: startsForGoalId,
        lessonId,
        onOpened,
        onSession: (id) => {
          visit.sessionId = id;
          keepStudySession({ opening, sessionId: id });
        },
        opening,
        renderedLearnerId: learnerId ?? undefined,
        runId: input?.runId,
        studySessionId: visit.sessionId,
      }),
    updateLessonClock: (input) => sendLessonClock({ input, lessonId }),
    updateLessonPlace: (body) =>
      postToApp<LessonPlaceOutcome>({
        body,
        keepalive: true,
        path: `/api/library/lessons/${encodeURIComponent(lessonId)}/place`,
      }),
  };
}
