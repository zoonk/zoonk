import { type LessonPlaceOutcome } from "@zoonk/core/lesson-player/update-lesson-place";
import { requestCodeRun } from "@zoonk/learner-web/lib/code-runs/code-run-request";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { setReadingScriptAction } from "@zoonk/learner-web/lib/language/reading-script-action";
import { sendLessonClock } from "@zoonk/learner-web/lib/lessons/lesson-clock-request";
import {
  getExampleLine,
  requestActivityHint,
  requestAnswerExplanation,
  requestExampleLine,
} from "@zoonk/learner-web/lib/lessons/lesson-help-requests";
import { STUDY_SESSION_PARAM } from "@zoonk/learner-web/lib/lessons/lesson-player-params";
import { checkLessonStep } from "@zoonk/learner-web/lib/lessons/lesson-step-check";
import { saveLessonIn } from "@zoonk/learner-web/lib/saved-lessons/save-lesson";
import { type LessonOpening } from "@zoonk/learner-web/lib/session/lesson-opening";
import { requestSpokenGrade } from "@zoonk/learner-web/lib/speech/spoken-answer-request";
import { SPOKEN_TAKE_REQUESTS } from "@zoonk/learner-web/lib/speech/spoken-take-requests";
import { setSoundsEnabledAction } from "@zoonk/learner-web/settings/appearance-actions";
import { type LessonPlayerAdapters } from "@zoonk/player/lesson/lesson-player-types";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import {
  completeLibraryLessonAction,
  getLessonFiguresAction,
  getLessonPicturesAction,
} from "./lesson-player-actions";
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
  goalId,
  learnerId,
  lessonId,
  startsForGoalId,
  studySessionId,
  opening,
  onOpened,
  targetLanguage,
}: {
  /** The active goal: a lesson is saved from one, so without it the player has no bookmark. */
  goalId: string | null;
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
    getLessonFigures: () => getLessonFiguresAction(lessonId),
    getLessonPictures: (stepIds) => getLessonPicturesAction(lessonId, stepIds),
    gradeSpokenAnswer: (input) => requestSpokenGrade({ ...input, studySessionId: visit.sessionId }),
    hint: requestActivityHint,
    requestExampleLine,
    runCode: requestCodeRun,
    ...(goalId && { saveLesson: saveLessonIn(goalId) }),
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
    uploadSketch: async (file) => {
      const { uploadSketch } = await import("@zoonk/learner-web/lib/goals/goal-uploads");
      return uploadSketch(file);
    },
  };
}
