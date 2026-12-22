"use client";

import { type PlayedSet } from "@zoonk/core/library/instruments/play-contract";
import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { QuestionSecondAction } from "@zoonk/learn/_components/question-actions";
import {
  QuestionOptionProvider,
  usePlacedQuestionOption,
} from "@zoonk/learn/_components/question-option";
import { TaskClose } from "@zoonk/learn/_components/task-close";
import {
  TaskHeader,
  TaskHeaderBar,
  TaskHeaderSegments,
  TaskHeaderSide,
  TaskHeaderTitle,
} from "@zoonk/learn/_components/task-header";
import {
  TaskActionBar,
  TaskActionLabel,
  TaskActions,
  TaskBody,
  TaskHeaderMiddle,
} from "@zoonk/learn/_components/task-layout";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import {
  type StoryMoment,
  type StudyBlockDetail,
  type StudyFinishOutcome,
  type StudyMomentView,
} from "@zoonk/learn/session/session-types";
import { SessionStory } from "@zoonk/learn/session/story/session-story";
import { getBlockStoryBeats } from "@zoonk/learn/session/story/story-beats";
import { TaskStudyBlockSkipMenu } from "@zoonk/learn/session/study-block-skip-menu";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { keep, readKept } from "../../_utils/kept-on-device";
import { CanvasBoundary } from "../browser-canvas";
import { notationEngine } from "../notation-player/notation-engine";
import { LeftHandedProvider, type LeftHandedSetting, useLeftHanded } from "./left-handed";
import { useMicrophoneNote } from "./microphone-note";
import { NoMicrophoneAction } from "./no-microphone-action";
import { PlayBridgePicture } from "./play-bridge";
import { PLAY_WORK_KEY, partSegments, readPlayWork } from "./play-progress";
import { PlaySetView } from "./play-set-view";
import { isPlayedOut, newPlayWork, toPlayedSet } from "./play-work";
import { PlayedStrips } from "./played-strips";
import { type PlaySet, usePlaySet } from "./use-play-set";
import { useSetWords } from "./use-set-words";

const PERCENT = 100;

type View = "bridge" | "result" | "set";

function blockKey(blockId: string): string {
  return `zoonk:play-block:${blockId}`;
}

function PlayBlockHeader({
  exitHref,
  score: { parts },
  set: { snapshot },
  title,
  view,
}: {
  exitHref: string;
  score: PlayScore;
  set: PlaySet;
  title: string;
  view: View;
}) {
  const t = useExtracted();
  const option = usePlacedQuestionOption();
  const current = view === "result" ? parts.length : snapshot.part;
  const tune = view === "set" ? parts[snapshot.part]?.title : undefined;

  return (
    <TaskHeader className="bg-background sticky top-0">
      <TaskHeaderBar>
        <TaskHeaderSide align="start">
          <TaskClose href={exitHref} />
        </TaskHeaderSide>
        <TaskHeaderMiddle>
          <TaskHeaderTitle title={tune ?? title} />
        </TaskHeaderMiddle>
        <TaskHeaderSide align="end">
          <TaskStudyBlockSkipMenu label={t("Options")}>{option}</TaskStudyBlockSkipMenu>
        </TaskHeaderSide>
      </TaskHeaderBar>
      <TaskHeaderSegments
        label={title}
        segments={partSegments({ current, parts })}
        value={(current / parts.length) * PERCENT}
      />
    </TaskHeader>
  );
}

function BridgeView({
  onStart,
  score,
}: {
  onStart: (options: { along: boolean }) => void;
  score: PlayScore;
}) {
  const t = useExtracted();
  const { isOn: isFlipped } = useLeftHanded();
  const microphoneNote = useMicrophoneNote();

  return (
    <>
      <TaskBody>
        <h1 className="text-title">{t("Keep the screen where you can see it")}</h1>
        <PlayBridgePicture isFlipped={isFlipped} score={score} />
      </TaskBody>
      <TaskActionBar note={microphoneNote}>
        <TaskActions secondary={<NoMicrophoneAction onClick={() => onStart({ along: true })} />}>
          <EnterButton onClick={() => onStart({ along: false })}>
            <TaskActionLabel>
              {t({
                description: "[start-button] Button that starts a learning activity.",
                message: "Start",
              })}
            </TaskActionLabel>
          </EnterButton>
        </TaskActions>
      </TaskActionBar>
    </>
  );
}

function ResultView({
  failed,
  finishing,
  onAgain,
  onFinish,
  played,
  score,
}: {
  failed: boolean;
  finishing: boolean;
  onAgain: () => void;
  onFinish: () => void;
  played: PlayedSet;
  score: PlayScore;
}) {
  const t = useExtracted();
  const words = useSetWords(score);

  return (
    <>
      <TaskBody>
        <h1 className="text-title">{played.listened ? words.whatWasPlayed : words.playedAlong}</h1>
        <PlayedStrips played={played} score={score} />
      </TaskBody>
      <TaskActionBar note={failed && t("Something went wrong. Try again.")}>
        <TaskActions
          secondary={
            <QuestionSecondAction disabled={finishing} onClick={onAgain}>
              {t({
                description: "[replay] Button that plays the finished set once more.",
                id: "playSetAgain",
                message: "Again",
              })}
            </QuestionSecondAction>
          }
        >
          <EnterButton busy={finishing} onClick={onFinish}>
            <TaskActionLabel>{t("Continue")}</TaskActionLabel>
          </EnterButton>
        </TaskActions>
      </TaskActionBar>
    </>
  );
}

type Props = {
  block: StudyBlockDetail["block"];
  buddy: LearnBuddy | null;
  continueSession: (moment: StoryMoment) => Promise<boolean>;
  exitHref: string;
  finish: (played: PlayedSet) => Promise<StudyFinishOutcome>;
  score: PlayScore;
  title: string;
};

function BlockSet({
  block,
  exitHref,
  finish,
  onFinished,
  score,
  title,
}: Omit<Props, "buddy" | "continueSession"> & { onFinished: (moment: StudyMomentView) => void }) {
  const key = blockKey(block.id);

  const [work, setWork] = useState(
    () => readPlayWork({ [PLAY_WORK_KEY]: readKept(key) ?? "" }) ?? newPlayWork(score),
  );

  const [view, setView] = useState<View>(() => {
    if (isPlayedOut({ parts: score.parts, work })) {
      return "result";
    }

    return work.listened || work.isAlong ? "set" : "bridge";
  });

  const [status, setStatus] = useState<"failed" | "finishing" | "idle">("idle");

  const set = usePlaySet({
    onDone: (done) => {
      setWork(done);
      setView("result");
    },
    onWork: (next) => {
      // A finished set stays kept while it's played again, until the new one is finished too.
      if (
        !isPlayedOut({ parts: score.parts, work }) ||
        isPlayedOut({ parts: score.parts, work: next })
      ) {
        keep(key, JSON.stringify(next));
      }
    },
    score,
    work,
  });

  const played = toPlayedSet({ parts: score.parts, work });
  const readsStaff = score.parts.some((part) => part.view === "staff");

  useEffect(() => {
    if (readsStaff) {
      void notationEngine.load();
    }
  }, [readsStaff]);

  function start(options: { again?: boolean; along?: boolean }) {
    setStatus("idle");
    setView("set");
    void set.start(options);
  }

  async function end() {
    setStatus("finishing");

    const outcome = await finish(played).catch((): StudyFinishOutcome => ({ status: "failed" }));

    if (outcome.status === "finished") {
      keep(key, null);
      onFinished(outcome.moment);
    } else {
      setStatus("failed");
    }
  }

  return (
    // The stage sizes what it shows from its own height, which the page's minimum height doesn't set.
    <div className={cn("flex flex-col", view === "set" ? "h-dvh" : "flex-1")}>
      <PlayBlockHeader exitHref={exitHref} score={score} set={set} title={title} view={view} />
      {view === "bridge" && <BridgeView onStart={start} score={score} />}
      {view === "set" && <PlaySetView score={score} set={set} />}
      {view === "result" && (
        <ResultView
          failed={status === "failed"}
          finishing={status === "finishing"}
          onAgain={() => start({ again: true })}
          onFinish={() => void end()}
          played={played}
          score={score}
        />
      )}
    </div>
  );
}

/** An instrument course's practice, Review or stage end: one set, then what it earned. */
export function PlayBlock({
  buddy,
  continueSession,
  leftHanded,
  saveLeftHanded,
  ...props
}: Props & LeftHandedSetting) {
  const [moment, setMoment] = useState<StudyMomentView | null>(null);

  if (moment) {
    return (
      <SessionStory
        beats={getBlockStoryBeats({ result: moment, taskKind: props.block.kind })}
        buddy={buddy}
        exitHref={props.exitHref}
        moment={moment}
        onContinue={continueSession}
      />
    );
  }

  return (
    <QuestionOptionProvider>
      <div className="flex flex-1 flex-col" data-slot="play-block">
        {/* An unfinished set is kept on the device, which the server can't read. */}
        <CanvasBoundary fallback={<TaskBody />}>
          <LeftHandedProvider leftHanded={leftHanded} saveLeftHanded={saveLeftHanded}>
            <BlockSet {...props} onFinished={setMoment} />
          </LeftHandedProvider>
        </CanvasBoundary>
      </div>
    </QuestionOptionProvider>
  );
}
