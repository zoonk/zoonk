"use client";

import {
  QuestionBlock,
  type QuestionBlockProps,
} from "@zoonk/learn/session/question-block/question-block";
import { useEffect } from "react";
import { type QuestionTutorViewer, useQuestionTutor } from "../components/learn/use-question-tutor";
import { LazySessionBlockScreen, preloadBlockScreen } from "./lazy-block-screen";

export type SessionQuestionBlockProps = Omit<
  QuestionBlockProps,
  "buddy" | "renderScreen" | "tutor"
> & { sessionId: string; viewer: QuestionTutorViewer };

/** A block that opens on a question asked as it is; a lesson screen can still follow it. */
export function SessionQuestionBlock({ sessionId, viewer, ...props }: SessionQuestionBlockProps) {
  const tutor = useQuestionTutor(viewer);
  const { actions, detail } = props;
  const holdsScreens = detail.questions.some((question) => question.screen);

  useEffect(() => {
    if (holdsScreens) {
      preloadBlockScreen();
    }
  }, [holdsScreens]);

  return (
    <QuestionBlock
      {...props}
      buddy={viewer.buddy}
      renderScreen={(screen) => (
        <LazySessionBlockScreen
          {...screen}
          blockId={detail.block.id}
          refresh={actions.refresh}
          sessionId={sessionId}
        />
      )}
      tutor={tutor}
    />
  );
}
