"use client";

import {
  type LessonQuestionResource,
  type LessonScreenSuggestion,
  type LessonTutorSuggestion,
  type TutorTarget,
} from "@zoonk/core/lesson-questions/contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { type MissionMomentView } from "@zoonk/core/sessions/completion-contract";
import { preloadTutorCards } from "@zoonk/learn/conversation/tutor-cards";
import { useCallback, useEffect, useRef } from "react";
import { type LessonTutorConfig } from "../lesson/tutor/lesson-tutor-context";
import { type LessonQuestionConnection } from "./lesson-question-api";
import { type LessonQuestionContext } from "./lesson-question-context";
import { getLessonQuestionScope } from "./lesson-question-scope";
import { type LessonQuestionState, type OfferedSuggestion } from "./lesson-question-state";
import { hasTutorOffer } from "./lesson-question-status";
import { preloadTutorMarkdown } from "./tutor-markdown-preload";
import { useLessonQuestionAnswers } from "./use-lesson-question-answers";
import { useLessonQuestionRecovery } from "./use-lesson-question-recovery";
import {
  type LessonQuestionThreadPage,
  useLessonQuestionSessions,
} from "./use-lesson-question-sessions";
import { useLessonQuestionThread } from "./use-lesson-question-thread";
import { useRefreshTutorOffers } from "./use-refresh-tutor-offers";
import { useSendLessonQuestion } from "./use-send-lesson-question";
import {
  type DecideTeachingChange,
  useDecideTeachingChange,
  useLearnedSuggestion,
  useRefreshTutorFigures,
} from "./use-tutor-figures";

export type LessonQuestionHost = {
  activeContext: LessonQuestionContext;
  prompts?: LessonTutorConfig["prompts"];
  canAskQuestions: boolean;
  /** The active context's thread as the page read it, there from the first render. */
  initialThread?: LessonQuestionThreadPage | null;
  lessonStepIds: readonly string[];
  onMissionMoment?: (moment: MissionMomentView | null) => void;
  onQuestionRejected?: (rejected: { context: LessonQuestionContext }) => void;
  onQuestionSaved?: (saved: {
    context: LessonQuestionContext;
    question: LessonQuestionResource;
  }) => void;
  page?: boolean;
  preload?: boolean;
  suggestions?: readonly LessonTutorSuggestion[];
  /** An example tutor offers only its suggestions (see `LessonTutorConfig`). */
  suggestionsOnly?: boolean;
};

const NO_SUGGESTIONS: readonly LessonTutorSuggestion[] = [];

type UseLessonQuestionsInput = LessonQuestionHost & {
  connection: LessonQuestionConnection;
  target: TutorTarget;
};

type LessonQuestionAsk = {
  context: LessonQuestionContext;
  question: string;
  suggestion?: LessonScreenSuggestion;
};

export type LessonQuestionController = {
  answerPlanChange: (change: PlanChangeView) => void;
  decideTeachingChange: DecideTeachingChange;
  /** Asked as the learner's own question in place of the comparison; null keeps it. */
  learnedSuggestion: string | null;
  ask: (question: LessonQuestionAsk) => Promise<void>;
  prompts: LessonTutorConfig["prompts"];
  canAskQuestions: boolean;
  changeDraft: (draft: string) => void;
  checkAnswer: (questionId: string) => Promise<void>;
  chooseSuggestion: (suggestion: OfferedSuggestion) => void;
  close: () => void;
  latestOffer: LessonQuestionResource | undefined;
  load: () => Promise<boolean>;
  loadEarlier: () => Promise<void>;
  open: (context: LessonQuestionContext, options?: { keepDraft?: boolean }) => void;
  retryAnswer: (questionId: string) => Promise<void>;
  send: () => Promise<void>;
  sendSuggestion: (suggestion: OfferedSuggestion) => Promise<void>;
  state: LessonQuestionState;
  suggestions: readonly LessonTutorSuggestion[];
  suggestionsOnly: boolean;
  unresolvedQuestion: string | null;
};

export function useLessonQuestions({
  activeContext,
  prompts,
  canAskQuestions,
  connection,
  initialThread = null,
  lessonStepIds,
  onMissionMoment,
  onQuestionRejected,
  onQuestionSaved,
  page = false,
  preload = true,
  suggestions = NO_SUGGESTIONS,
  suggestionsOnly = false,
  target,
}: UseLessonQuestionsInput): LessonQuestionController {
  const { state, dispatch, dispatchToContext, getState } = useLessonQuestionSessions({
    activeContext,
    initialThread,
  });

  const { load, loadEarlier, loadThread, reconcileLatestThread } = useLessonQuestionThread({
    canAskQuestions,
    connection,
    dispatch,
    dispatchToContext,
    getState,
    state,
    target,
  });

  useRefreshTutorFigures({ connection, dispatch, state });

  // Read while the learner is on the screen, so the chip is there before they open the sheet.
  const learnedSuggestion = useLearnedSuggestion({
    connection,
    context: activeContext,
    enabled: canAskQuestions && !suggestionsOnly,
  });

  const getOpenState = useCallback(() => getState(state.context), [getState, state.context]);

  const decideTeachingChange = useDecideTeachingChange({
    connection,
    dispatch,
    getState: getOpenState,
  });

  useRefreshTutorOffers({
    connection,
    dispatch,
    shown: canAskQuestions && (page || state.isOpen),
    state,
    target,
  });

  const preloadedScopes = useRef(new Set<string>());
  const openedScopes = useRef(new Set<string>());

  useEffect(() => {
    const scope = getLessonQuestionScope(activeContext);

    if (preload && canAskQuestions && !preloadedScopes.current.has(scope)) {
      preloadedScopes.current.add(scope);
      void loadThread(activeContext);
    }
  }, [activeContext, canAskQuestions, loadThread, preload]);

  useEffect(() => {
    const answers = state.questions.flatMap(({ answer }) => (answer ? [answer] : []));

    if (answers.length > 0 || (page && canAskQuestions)) {
      preloadTutorMarkdown(answers);
    }

    if (state.questions.some(({ planChange, toolOffer }) => planChange || toolOffer)) {
      preloadTutorCards();
    }
  }, [canAskQuestions, page, state.questions]);

  const open = useCallback(
    (context: LessonQuestionContext, { keepDraft = false }: { keepDraft?: boolean } = {}) => {
      preloadTutorMarkdown();
      dispatchToContext({ action: { context, keepDraft, type: "open" }, context });

      const scope = getLessonQuestionScope(context);

      const needsRefresh =
        openedScopes.current.has(scope) ||
        !preloadedScopes.current.has(scope) ||
        getState(context).error === "load";

      openedScopes.current.add(scope);

      if (canAskQuestions && needsRefresh) {
        preloadedScopes.current.add(scope);
        void loadThread(context);
      }
    },
    [canAskQuestions, dispatchToContext, getState, loadThread],
  );

  const close = useCallback(() => dispatch({ type: "close" }), [dispatch]);

  const changeDraft = useCallback(
    (draft: string) => dispatch({ draft, type: "draftChanged" }),
    [dispatch],
  );

  const chooseSuggestion = useCallback(
    (suggestion: OfferedSuggestion) => dispatch({ suggestion, type: "suggestionChosen" }),
    [dispatch],
  );

  const { checkAnswer, retryAnswer, streamAnswer } = useLessonQuestionAnswers({
    canAskQuestions,
    connection,
    dispatch,
    dispatchToContext,
    getState,
    state,
  });

  const answerPlanChange = useCallback(
    (change: PlanChangeView) => dispatch({ change, type: "planChangeAnswered" }),
    [dispatch],
  );

  const { ask, send, sendSuggestion, unresolvedQuestion } = useSendLessonQuestion({
    canAskQuestions,
    connection,
    dispatchToContext,
    getState,
    lessonStepIds,
    onMissionMoment,
    onQuestionRejected,
    onQuestionSaved,
    reconcileThread: reconcileLatestThread,
    state,
    streamAnswer,
    target,
  });

  useLessonQuestionRecovery({
    canAskQuestions,
    connection,
    dispatch,
    isShown: page || state.isOpen,
    state,
  });

  return {
    answerPlanChange,
    ask,
    canAskQuestions,
    changeDraft,
    checkAnswer,
    chooseSuggestion,
    close,
    decideTeachingChange,
    latestOffer: state.questions.findLast(hasTutorOffer),
    learnedSuggestion,
    load,
    loadEarlier,
    open,
    prompts,
    retryAnswer,
    send,
    sendSuggestion,
    state,
    suggestions,
    suggestionsOnly,
    unresolvedQuestion,
  };
}
