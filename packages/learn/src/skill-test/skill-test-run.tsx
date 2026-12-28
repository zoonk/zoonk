"use client";

import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { useState } from "react";
import { useOnReturn } from "../_utils/use-on-return";
import { useTimeLeft } from "../_utils/use-time-left";
import { SkillTestEnd } from "./skill-test-end";
import { SkillTestChecking, SkillTestTimeUp } from "./skill-test-finish";
import { SkillTestPaused } from "./skill-test-paused";
import { SkillTestQuestion } from "./skill-test-question";
import { SkillTestTalkScreen } from "./skill-test-talk";
import {
  type SkillTestActions,
  type SkillTestPerson,
  type SkillTestView,
} from "./skill-test-types";
import { SkillTestWriting } from "./skill-test-writing";
import { forgetTextDraft } from "./use-text-draft";

const GRADING_POLL_MS = 3000;
const GRADING_POLLS = 30;

/** While another device's request is grading the sitting, it's read again until its result is in. */
async function finishSitting(
  actions: Pick<SkillTestActions, "finish" | "read">,
): Promise<SkillTestView | null> {
  const wait = async (view: SkillTestView | null, tries: number): Promise<SkillTestView | null> => {
    if (!view || view.result || tries === 0) {
      return view?.result ? view : null;
    }

    await new Promise((resolve) => {
      setTimeout(resolve, GRADING_POLL_MS);
    });

    return wait(await actions.read(), tries - 1);
  };

  return wait(await actions.finish(), GRADING_POLLS);
}

/** Every action's failure reads the same here: nothing came back. */
function quietly<Result>(request: Promise<Result | null>): Promise<Result | null> {
  return request.catch(() => null);
}

/** The server's deadline on this device's clock, whatever that one says; null while it's stopped. */
function toDeadline({ dueAt, now }: SkillTestView) {
  return dueAt === null ? null : Date.now() + Date.parse(dueAt) - Date.parse(now);
}

function useSkillTest({ actions, initial }: { actions: SkillTestActions; initial: SkillTestView }) {
  const [view, setView] = useState(initial);
  const [deadline, setDeadline] = useState(() => toDeadline(initial));
  const [hasTalked, setHasTalked] = useState(false);
  const [isTalking, setIsTalking] = useState(false);
  const [isSilent, setIsSilent] = useState(false);
  const [isTimeUp, setIsTimeUp] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [failures, setFailures] = useState(0);
  const isOver = useTimeLeft({ deadline }) === 0;

  /** False when it didn't go through. */
  const keep = (next: SkillTestView | null) => {
    if (next) {
      // The call that stopped the clock is still on screen, to be made again.
      setView({ ...next, conversation: next.conversation ?? view.conversation });

      if (next.dueAt !== view.dueAt) {
        setDeadline(toDeadline(next));
        setIsTimeUp(false);
      }
    }

    return next !== null;
  };

  const finish = async () => {
    setFinishing(true);
    const isFinished = keep(await quietly(finishSitting(actions)));
    setFinishing(false);
    setFailures((count) => (isFinished ? 0 : count + 1));
  };

  const sendTalk = async () => {
    setHasTalked(true);
    setFinishing(true);
    const next = await quietly(actions.sendTalk());

    if (!next) {
      setFinishing(false);
      setFailures((count) => count + 1);
      return;
    }

    setHasTalked(false);

    if (next.stage === "speaking" || next.stage === "paused") {
      keep(next);
      setIsSilent(next.stage === "speaking");
      setFinishing(false);
      return;
    }

    setFailures(0);
    await finish();
  };

  const readAgain = () => void quietly(actions.read()).then(keep);

  useOnReturn(() => {
    if (!isTalking && !finishing && !view.result) {
      readAgain();
    }
  });

  return {
    /** The last answer opens the result with it, on the button that sent it. */
    answer: async (answer: Parameters<SkillTestActions["answer"]>[0]) => {
      const next = await quietly(actions.answer(answer));
      const isLast = next?.stage === "finish" && !isOver;
      return keep(isLast ? ((await quietly(finishSitting(actions))) ?? next) : next);
    },
    deadline,
    endTalk: async (wasLive: boolean) => {
      setIsTalking(false);
      await (wasLive ? sendTalk() : quietly(actions.read()).then(keep));
    },
    failures,
    finish,
    finishing,
    hasTalked,
    isOver,
    isSilent,
    isTalking,
    isTimeUp,
    onOver: () => setIsTimeUp(true),
    onTalk: () => {
      setIsSilent(false);
      setIsTalking(true);
    },
    readAgain,
    resume: async () => keep(await quietly(actions.resume())),
    retryFinish: () => void (hasTalked ? sendTalk() : finish()),
    sendText: async (text: string) => {
      const next = await quietly(actions.sendText(text));

      if (next) {
        forgetTextDraft(view.id);
      }

      return keep(next);
    },
    view,
    /** The time is up and nothing on screen still has something to send. */
    waitsForResult:
      view.stage === "finish" || isTimeUp || (isOver && view.stage === "speaking" && !isTalking),
  };
}

/** One sitting, from its first question to its result, whichever part it opens on. */
export function SkillTestRun({
  actions,
  exitHref,
  initial,
  onLearn,
  onShow,
  person,
}: {
  actions: SkillTestActions;
  exitHref: string;
  initial: SkillTestView;
  onLearn: (goalId: string | null) => void;
  /** Puts the skill on the learner's page. False when the page didn't take it. */
  onShow: () => Promise<boolean>;
  person: SkillTestPerson;
}) {
  const test = useSkillTest({ actions, initial });
  const { deadline, failures, finishing, isOver, view } = test;
  const screen = { deadline, exitHref, onOver: test.onOver, view };
  const isLanguage = view.target.kind === "languageLevel";

  if (view.result) {
    return (
      <CelebrationScope play={!initial.result}>
        <SkillTestEnd
          exitHref={exitHref}
          onLearn={onLearn}
          onShow={onShow}
          person={person}
          result={view.result}
          view={view}
        />
      </CelebrationScope>
    );
  }

  if (test.hasTalked || (isLanguage && finishing)) {
    return <SkillTestChecking exitHref={exitHref} failures={failures} onRetry={test.retryFinish} />;
  }

  if (test.waitsForResult) {
    return (
      <SkillTestTimeUp
        busy={finishing}
        exitHref={exitHref}
        failures={failures}
        isTimeUp={isOver}
        onFinish={() => void test.finish()}
        view={view}
      />
    );
  }

  if (view.stage === "paused" && !test.isTalking) {
    return <SkillTestPaused exitHref={exitHref} onResume={test.resume} view={view} />;
  }

  if (view.stage === "writing" && view.writing) {
    return (
      <SkillTestWriting
        {...screen}
        onSave={actions.saveText}
        onSend={test.sendText}
        writing={view.writing}
      />
    );
  }

  if ((view.stage === "speaking" || test.isTalking) && view.conversation) {
    return (
      <SkillTestTalkScreen
        actions={actions.call}
        conversation={view.conversation}
        deadline={deadline}
        exitHref={exitHref}
        isSilent={test.isSilent}
        onEnded={(wasLive) => void test.endTalk(wasLive)}
        onStart={test.onTalk}
        onStopped={test.readAgain}
        view={{ ...view, stage: "speaking" }}
      />
    );
  }

  return <SkillTestQuestion {...screen} onAnswer={test.answer} />;
}
