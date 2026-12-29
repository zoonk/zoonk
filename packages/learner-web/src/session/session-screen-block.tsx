"use client";

import { type QuestionTutor } from "@zoonk/learn/questions/question-tutor";
import { ScreenBlock, mayAskPlainly } from "@zoonk/learn/session/question-block/screen-block";
import dynamic from "next/dynamic";
import { useState } from "react";
import { SessionBlockScreen } from "./session-block-screen";
import { type SessionQuestionBlockProps } from "./session-question-block";

/** Without `ssr` it loads after the page is live. */
const LateQuestionTutor = dynamic(
  () => import("./question-tutor-reader").then((mod) => mod.QuestionTutorReader),
  { ssr: false },
);

/**
 * A block that opens on a lesson screen, so the screens' code comes with it. The buddy is only
 * asked about a question asked as it is.
 */
export function SessionScreenBlock({ sessionId, viewer, ...props }: SessionQuestionBlockProps) {
  const { actions, detail } = props;
  const [tutor, setTutor] = useState<QuestionTutor | null>(null);

  return (
    <>
      {mayAskPlainly(detail) && <LateQuestionTutor onTutor={setTutor} viewer={viewer} />}
      <ScreenBlock
        {...props}
        buddy={viewer.buddy}
        renderScreen={(screen) => (
          <SessionBlockScreen
            {...screen}
            blockId={detail.block.id}
            refresh={actions.refresh}
            sessionId={sessionId}
          />
        )}
        tutor={tutor}
      />
    </>
  );
}
