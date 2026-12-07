"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { useTutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useMemo } from "react";
import { type LessonTutorConfig } from "../lesson/tutor/lesson-tutor-context";
import { type CallAbout } from "./call-about";
import { type CallSuggestion, getCallSubject } from "./call-subject";
import { LessonQuestionDrawer } from "./lesson-question-panel";
import {
  LessonQuestionHostProvider,
  useLessonQuestionController,
} from "./lesson-question-provider";

const CALL_CONTEXT = { kind: "call" } as const;
const NO_STEPS: readonly string[] = [];

function useCallQuestion() {
  const t = useExtracted();

  return (suggestion: CallSuggestion): string => {
    switch (suggestion.kind) {
      case "approach":
        return t("How could I approach this situation?");
      case "estimate":
        return t("Why did I get this estimate?");
      case "missedGoal":
        return t({
          description:
            "A question the learner can send their study buddy after a call where they didn't say everything the call's goals asked for.",
          message: "Why didn't I get every goal across?",
        });
      case "otherWay":
        return t({
          description:
            "A question the learner can send their study buddy after a call; 'it' is the phrase the call's review suggests saying better.",
          message: "How else could I say it?",
        });
      case "practiceFirst":
        return t("What should I practice first?");
      case "practiceNext":
        return t("What should I practice next?");
      case "word":
        return t({
          description:
            "A question the learner can send their study buddy after a call; {word} is a word they said, in the language they're learning.",
          message: "How do I say “{word}”?",
          values: { word: suggestion.word },
        });
      default:
        return suggestion satisfies never;
    }
  };
}

function useCallLabels(about: CallAbout) {
  const t = useExtracted();

  return {
    call: {
      description: t("Ask questions about this call"),
      threadLabel: t("Questions about this call"),
      turnLabel: t("About this call"),
    },
    speakingMock: {
      description: t("Ask questions about this speaking mock"),
      threadLabel: t("Questions about this speaking mock"),
      turnLabel: t("About this speaking mock"),
    },
    task: {
      description: t("Ask questions about this task"),
      threadLabel: t("Questions about this task"),
      turnLabel: t("About this task"),
    },
  }[about];
}

function CallQuestionDrawer({
  identity,
  navigation,
  openRequest,
}: {
  identity: ReturnType<typeof useTutorIdentity>;
  navigation: LessonTutorConfig["navigation"];
  openRequest: number;
}) {
  const { open, state } = useLessonQuestionController();
  const openDrawer = useEffectEvent(() => open(CALL_CONTEXT));

  useEffect(() => {
    if (openRequest > 0) {
      openDrawer();
    }
  }, [openRequest]);

  return <LessonQuestionDrawer identity={identity} navigation={navigation} open={state.isOpen} />;
}

export function CallTutorDrawer({
  call,
  openRequest,
  tutor,
}: {
  call: LanguageConversationView;
  openRequest: number;
  tutor: LessonTutorConfig;
}) {
  const identity = useTutorIdentity(tutor.buddy);
  const callQuestion = useCallQuestion();
  const subject = getCallSubject(call);
  const labels = useCallLabels(subject.about);
  const target = useMemo(() => ({ callId: call.id, kind: "call" as const }), [call.id]);

  return (
    <LessonQuestionHostProvider
      connection={tutor.connection}
      host={{
        activeContext: CALL_CONTEXT,
        canAskQuestions: tutor.canAsk,
        lessonStepIds: NO_STEPS,
        preload: false,
      }}
      target={target}
    >
      <CallQuestionDrawer
        identity={identity}
        navigation={{
          ...tutor.navigation,
          call: {
            ...labels,
            suggestions: subject.suggestions.map((suggestion) => ({
              question: callQuestion(suggestion),
            })),
          },
        }}
        openRequest={openRequest}
      />
    </LessonQuestionHostProvider>
  );
}
