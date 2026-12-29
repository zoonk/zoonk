"use client";

import { useExtracted } from "next-intl";
import { useState } from "react";
import { useQuestionClock } from "../_utils/use-activity-clock";
import { useScreenAtTop } from "../_utils/use-screen-at-top";
import { useTimeLeft } from "../_utils/use-time-left";
import { ContentFeedbackMenu } from "../feedback/content-feedback-menu";
import { type AnswerSender } from "../mistakes/drill/drill-types";
import { ItemSetStimulus } from "../questions/item-set-stimulus";
import {
  TestQuestionBody,
  TestQuestionFooter,
  useQuestionAnswer,
} from "../questions/test-question";
import { usePreloadMath } from "../rich-text/use-preload-math";
import { type StudyQuestionAnswer } from "../session/session-types";
import { SkillTestFrame } from "./skill-test-frame";
import { type SkillTestAnswer, type SkillTestView } from "./skill-test-types";

/**
 * One question at a time, as the server hands them out: the next comes with the answer saved, so no
 * device ever holds a question its learner hasn't reached.
 */
export function SkillTestQuestion({
  deadline,
  exitHref,
  onAnswer,
  onOver,
  view,
}: {
  deadline: number | null;
  exitHref: string;
  /** False when it didn't go through. */
  onAnswer: (answer: SkillTestAnswer) => Promise<boolean>;
  /** The time ran out, with what was picked already sent as it was. */
  onOver: () => void;
  view: SkillTestView;
}) {
  const t = useExtracted();
  const { answered, next, target, total } = view;
  const [selected, setSelected] = useQuestionAnswer<StudyQuestionAnswer>(next ?? undefined);
  const [sender, setSender] = useState<AnswerSender | null>(null);
  const [failures, setFailures] = useState(0);
  const [unsent, setUnsent] = useState<SkillTestAnswer | null>(null);
  const clock = useQuestionClock();
  const [sending, setSending] = useState(false);
  usePreloadMath(next);
  useScreenAtTop(next?.itemId ?? null);

  const send = async (answer: SkillTestAnswer) => {
    setSending(true);
    setUnsent(answer);
    const isSaved = await onAnswer(answer);
    setSending(false);

    if (isSaved) {
      clock.restart();
      setFailures(0);
      setSender(null);
      setUnsent(null);
    } else {
      setFailures((count) => count + 1);
    }

    return isSaved;
  };

  const answerWith = (answer: StudyQuestionAnswer, by: AnswerSender) => {
    if (next && sender === null) {
      setSender(by);
      void send({ answer, durationMs: clock.durationMs(), itemId: next.itemId });
    }
  };

  const sendLast = async () => {
    if (next && selected && !unsent) {
      setSender("check");
      await send({ answer: selected, durationMs: clock.durationMs(), itemId: next.itemId });
    } else if (unsent && !sending) {
      await send(unsent);
    }

    onOver();
  };

  useTimeLeft({ deadline, onTimeUp: () => void sendLast() });

  if (!next) {
    return null;
  }

  return (
    <SkillTestFrame
      deadline={deadline}
      exitHref={exitHref}
      footer={
        <TestQuestionFooter
          failures={failures}
          isLast={target.kind === "course" && answered + 1 === total}
          locked={sender !== null}
          onDontKnow={() => answerWith({ dontKnow: true }, "notSure")}
          onNext={() => selected && answerWith(selected, "check")}
          onRetry={() => {
            if (unsent && !sending) {
              void send(unsent);
            }
          }}
          pending={sending}
          selected={selected !== null}
          sender={sender}
        />
      }
      headerEnd={
        <ContentFeedbackMenu
          label={t("Question options")}
          screen="skill-test"
          target={{ contentId: next.itemId, contentKind: "item" }}
        />
      }
      view={view}
    >
      <TestQuestionBody
        inputs={next}
        locked={sender !== null}
        media={next.set && <ItemSetStimulus key={next.itemId} set={next.set} />}
        onAnswer={(answer) => answerWith(answer, "check")}
        onSelect={setSelected}
        question={next}
        selected={selected}
        toAnswer={(answer) => answer}
        trueFalseLabels="trueFalse"
      />
    </SkillTestFrame>
  );
}
