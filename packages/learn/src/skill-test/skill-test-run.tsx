"use client";

import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { useEffect, useEffectEvent, useState } from "react";
import { useOnReturn } from "../_utils/use-on-return";
import { useTimeLeft } from "../_utils/use-time-left";
import { createOnDemandTaskScreen } from "../shell/on-demand-task-screen";
import { SkillTestTimeUp } from "./skill-test-finish";
import { SkillTestPaused } from "./skill-test-paused";
import { SkillTestQuestion } from "./skill-test-question";
import {
  type SentPart,
  type SkillTestActions,
  type SkillTestPerson,
  type SkillTestSaved,
  type SkillTestView,
} from "./skill-test-types";
import { forgetTextDraft, useKeptText } from "./use-text-draft";

/** The questions come first, so what's after them loads after the page and is in before they end. */
const endScreen = createOnDemand(() => import("./skill-test-end"));
const checkingScreen = createOnDemand(() => import("./skill-test-checking"));
const talkScreen = createOnDemand(() => import("./skill-test-talk"));
const writingScreen = createOnDemand(() => import("./skill-test-writing"));

const EndWhenLoaded = createOnDemandTaskScreen(endScreen);
const CheckingWhenLoaded = createOnDemandTaskScreen(checkingScreen);
const TalkWhenLoaded = createOnDemandTaskScreen(talkScreen);
const WritingWhenLoaded = createOnDemandTaskScreen(writingScreen);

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

/** The answer or the words sent last, until the server takes them: nothing is graded without them. */
type Owed = { isSending: boolean; part: SentPart; send: () => Promise<SkillTestSaved | null> };

function useSkillTest({ actions, initial }: { actions: SkillTestActions; initial: SkillTestView }) {
  const [view, setView] = useState(initial);
  const [deadline, setDeadline] = useState(() => toDeadline(initial));
  const [hasTalked, setHasTalked] = useState(false);
  const [isTalking, setIsTalking] = useState(false);
  const [isSilent, setIsSilent] = useState(false);
  const [isTimeUp, setIsTimeUp] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [failures, setFailures] = useState(0);
  const [sent, setSent] = useState<Owed | null>(null);
  const [lost, setLost] = useState<SentPart | null>(null);
  const kept = useKeptText(initial.id);
  const opensOver = initial.stage === "finish";
  /** Opened once the time was up, with words on this device to send first. */
  const opensWithText = opensOver && Boolean(kept?.trim());

  const owed =
    sent ??
    (opensWithText && lost === null
      ? { isSending: true, part: "text" as const, send: () => actions.sendText(kept ?? "") }
      : null);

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

      if (next.result) {
        forgetTextDraft(next.id);
      }
    }

    return next !== null;
  };

  /** What came back for the last answer or words sent. False when they're still owed. */
  const settle = ({ part, send }: Pick<Owed, "part" | "send">, saved: SkillTestSaved | null) => {
    const next = saved?.view ?? null;
    // Still on the text: the server's clock hadn't run out, so it counted too few words.
    const isTaken = keep(next) && !(view.stage === "writing" && next?.stage === "writing");
    setSent(isTaken ? null : { isSending: false, part, send });
    setLost(saved?.isSaved === false && next?.stage === "finish" ? part : null);
    setFailures((count) => (isTaken ? 0 : count + 1));

    if (part === "text" && saved?.isSaved) {
      forgetTextDraft(view.id);
    }

    return isTaken;
  };

  const handIn = async (next: Pick<Owed, "part" | "send">) => {
    setSent({ ...next, isSending: true });
    return settle(next, await quietly(next.send()));
  };

  const sendText = (text: string) => handIn({ part: "text", send: () => actions.sendText(text) });

  const sendKept = useEffectEvent(() => {
    if (owed) {
      void quietly(owed.send()).then((saved) => settle(owed, saved));
    }
  });

  useEffect(() => {
    if (opensWithText) {
      sendKept();
    }
  }, [opensWithText]);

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
    if (isTalking || finishing || owed?.isSending || view.result) {
      return;
    }

    // A read would only say the time is up.
    if (owed && (isTimeUp || view.stage === "finish")) {
      void handIn(owed);
    } else {
      readAgain();
    }
  });

  return {
    /** The last answer opens the result with it, on the button that sent it. */
    answer: (answer: Parameters<SkillTestActions["answer"]>[0]) =>
      handIn({
        part: "answer",
        send: async () => {
          const saved = await actions.answer(answer);
          const isLast = saved?.isSaved && saved.view.stage === "finish" && !isOver;
          const finished = isLast ? await quietly(finishSitting(actions)) : null;
          return finished ? { isSaved: true, view: finished } : saved;
        },
      }),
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
    isSaved: owed === null && (!opensOver || kept !== undefined),
    isSilent,
    isTalking,
    isTimeUp,
    lost,
    onOver: () => setIsTimeUp(true),
    onTalk: () => {
      setIsSilent(false);
      setIsTalking(true);
    },
    owed,
    readAgain,
    resume: async () => keep(await quietly(actions.resume())),
    retryFinish: () => void (hasTalked ? sendTalk() : finish()),
    retryTimeUp: () => void (owed ? handIn(owed) : finish()),
    sendText,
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

  endScreen.useLoadAfterPage();
  checkingScreen.useLoadAfterPage({ enabled: isLanguage });
  talkScreen.useLoadAfterPage({ enabled: isLanguage });
  writingScreen.useLoadAfterPage({ enabled: isLanguage });

  const { conversation, result, writing } = view;

  if (result) {
    return (
      <CelebrationScope play={!initial.result}>
        <EndWhenLoaded
          exitHref={exitHref}
          render={({ SkillTestEnd }) => (
            <SkillTestEnd
              exitHref={exitHref}
              onLearn={onLearn}
              onShow={onShow}
              person={person}
              result={result}
              view={view}
            />
          )}
        />
      </CelebrationScope>
    );
  }

  if (test.hasTalked || (isLanguage && finishing)) {
    return (
      <CheckingWhenLoaded
        exitHref={exitHref}
        render={({ SkillTestChecking }) => (
          <SkillTestChecking exitHref={exitHref} failures={failures} onRetry={test.retryFinish} />
        )}
      />
    );
  }

  if (test.waitsForResult) {
    return (
      <SkillTestTimeUp
        busy={finishing || test.owed?.isSending === true}
        exitHref={exitHref}
        failures={failures}
        isSaved={test.isSaved}
        isTimeUp={isOver}
        lost={test.lost}
        onFinish={() => void test.finish()}
        onRetry={test.retryTimeUp}
        view={view}
      />
    );
  }

  if (view.stage === "paused" && !test.isTalking) {
    return <SkillTestPaused exitHref={exitHref} onResume={test.resume} view={view} />;
  }

  if (view.stage === "writing" && writing) {
    return (
      <WritingWhenLoaded
        exitHref={exitHref}
        render={({ SkillTestWriting }) => (
          <SkillTestWriting
            {...screen}
            onSave={actions.saveText}
            onSend={test.sendText}
            writing={writing}
          />
        )}
      />
    );
  }

  if ((view.stage === "speaking" || test.isTalking) && conversation) {
    return (
      <TalkWhenLoaded
        exitHref={exitHref}
        render={({ SkillTestTalkScreen }) => (
          <SkillTestTalkScreen
            actions={actions.call}
            conversation={conversation}
            deadline={deadline}
            exitHref={exitHref}
            isSilent={test.isSilent}
            onEnded={(wasLive) => void test.endTalk(wasLive)}
            onStart={test.onTalk}
            onStopped={test.readAgain}
            view={{ ...view, stage: "speaking" }}
          />
        )}
      />
    );
  }

  return <SkillTestQuestion {...screen} onAnswer={test.answer} />;
}
