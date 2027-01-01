"use client";

import { useAwake } from "@/camera/use-awake";
import { toBoardWish } from "@/lib/room/board-wish";
import {
  type AskedQuestion,
  type RoomMove,
  type RoomQuestion,
  type RoomRun,
  type RoomSet,
  countAnswered,
  countBars,
  findQuestion,
  getCurrent,
  getTeamPlaces,
  hasNext,
  listToSave,
} from "@/lib/room/room-run";
import { getClassPath } from "@/lib/school-paths";
import { type PhoneRoom, moveRoom, putRoom } from "@/offline/phone-rooms";
import { type RoomToAsk } from "@zoonk/core/schools/room/get-room";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { ScanLineIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { CountPicker } from "./count-picker";
import { OpenBoard } from "./open-board";
import { RaceTrack, TEAM_BUDDIES, TeamBuddy } from "./race-track";
import { RoomBoardView } from "./room-board";
import { RoomCardsScreen } from "./room-cards-screen";
import { RoomEnd } from "./room-end";
import { RoomQuestionSheet } from "./room-question-sheet";
import { RoomStart } from "./room-start";
import { toSegments } from "./to-segments";
import { useBoardSender, useOpenRoom, useSendRooms } from "./use-room-sync";
import { useNextQuestion, useShowAnswer } from "./use-show-answer";

type Playing = {
  asked: AskedQuestion;
  boardButton: React.ReactNode;
  onMove: (move: RoomMove) => void;
  question: RoomQuestion;
  room: RoomToAsk;
  run: RoomRun;
  set: RoomSet;
};

/** In a race by hands, how many of each table got it. */
function TableHands({ asked, onMove, room, run }: Playing) {
  const t = useExtracted();

  return (
    <ol className="flex flex-col gap-2">
      {run.teams.map((team, index) => {
        const label = t("How many at table {table, number} got it?", { table: index + 1 });

        return (
          <li
            className="bg-muted/60 flex items-center gap-3 rounded-2xl p-3"
            key={TEAM_BUDDIES[index]}
          >
            <TeamBuddy className="h-12 w-auto" team={index} />
            <span className="text-muted-foreground min-w-0 flex-1 truncate text-sm">
              {team
                .flatMap(
                  (id) =>
                    room.students.find(({ enrollmentId }) => enrollmentId === id)?.name.short ?? [],
                )
                .join(", ")}
            </span>
            <CountPicker
              count={asked.hands[index] ?? 0}
              label={label}
              most={team.length}
              onPick={(count) => onMove({ count, kind: "hands", place: index })}
            />
          </li>
        );
      })}
    </ol>
  );
}

/** The question in the teacher's hand: to write or read out, to count hands on, and what the room said. */
function QuestionScreen({ onRead, ...playing }: Playing & { onRead: () => void }) {
  const t = useExtracted();
  const nextQuestion = useNextQuestion();
  const showAnswer = useShowAnswer();
  const { asked, boardButton, onMove, question, room, run, set } = playing;
  const { isShown } = asked;
  const isHands = run.way === "hands";
  const here = room.students.filter(({ isAway }) => !isAway).length;
  const isTableRace = run.isRace && isHands;
  const hasBars = !isTableRace && countAnswered(asked) > 0;

  const next = (
    <EnterButton onClick={() => onMove({ kind: "next" })}>
      <TaskActionLabel>
        {hasNext(run, set)
          ? nextQuestion
          : t({ description: "[finish-button] Ends the questions.", message: "Finish" })}
      </TaskActionLabel>
    </EnterButton>
  );

  return (
    <TaskFrame
      exitHref={getClassPath(room.classId)}
      footer={
        <TaskActions>
          {isShown && hasNext(run, set) && (
            <Button onClick={() => onMove({ kind: "end" })} size="xl" variant="outline">
              <TaskActionLabel>
                {t({ description: "[finish-button] Ends the questions.", message: "Finish" })}
              </TaskActionLabel>
            </Button>
          )}
          {isShown && next}
          {!isShown && isHands && (
            <EnterButton onClick={() => onMove({ kind: "show" })}>
              <TaskActionLabel>{showAnswer}</TaskActionLabel>
            </EnterButton>
          )}
          {!isShown && !isHands && (
            <EnterButton onClick={onRead}>
              <ScanLineIcon aria-hidden="true" data-icon="inline-start" />
              <TaskActionLabel>{t("Read the cards")}</TaskActionLabel>
            </EnterButton>
          )}
        </TaskActions>
      }
      headerEnd={boardButton}
      progress={{
        label: t({
          description: "[question-label] The questions a class is answering.",
          message: "Questions",
        }),
        segments: toSegments(run),
        value: (run.asked.length / run.length) * 100,
      }}
    >
      <RoomQuestionSheet
        answer={isShown ? { bars: hasBars ? countBars({ asked, question }) : null } : null}
        hands={
          isHands && !run.isRace
            ? {
                counts: asked.hands,
                most: here,
                onCount: ({ count, place }) => onMove({ count, kind: "hands", place }),
              }
            : null
        }
        question={question}
      />
      {isShown && isTableRace && <TableHands {...playing} />}
      {isShown && run.isRace && (
        <div className="@container w-full">
          <RaceTrack teams={getTeamPlaces({ run, set })} />
        </div>
      )}
    </TaskFrame>
  );
}

/** This very screen as the board, with what the teacher presses in its corner. */
function BoardHere({ onLeave, ...playing }: Playing & { onLeave: () => void }) {
  const t = useExtracted();
  const nextQuestion = useNextQuestion();
  const showAnswer = useShowAnswer();
  const { asked, onMove, room, run, set } = playing;
  const of = room.students.filter(({ isAway }) => !isAway).length;
  const wish = toBoardWish({ isSaved: false, of, run, set });
  useAwake(true);

  if (!wish) {
    return null;
  }

  return (
    <RoomBoardView
      actions={
        <EnterButton onClick={() => onMove({ kind: asked.isShown ? "next" : "show" })} size="lg">
          {asked.isShown || set.testId ? nextQuestion : showAnswer}
        </EnterButton>
      }
      board={{
        ...wish,
        beat: 0,
        className: room.className,
        goal: null,
        question: playing.question,
        screen: null,
        step: null,
        turn: 0,
        until: 0,
      }}
      exit={
        <Button
          aria-label={t("Leave the big screen")}
          onClick={onLeave}
          size="icon-lg"
          variant="ghost"
        >
          <XIcon aria-hidden="true" />
        </Button>
      }
    />
  );
}

function RoomPlay({
  hasBoard,
  isBoardHere,
  onLeaveBoard,
  ...playing
}: Playing & {
  /** The class reads the question somewhere else, so the phone goes straight to the cards. */
  hasBoard: boolean;
  isBoardHere: boolean;
  onLeaveBoard: () => void;
}) {
  const { asked, boardButton, onMove, question, room, run } = playing;
  const [readingId, setReadingId] = useState<string | null>(hasBoard ? asked.questionId : null);
  const [leftId, setLeftId] = useState<string | null>(null);

  if (isBoardHere) {
    return <BoardHere onLeave={onLeaveBoard} {...playing} />;
  }

  const isReading = readingId === asked.questionId || (hasBoard && leftId !== asked.questionId);

  return run.way === "cards" && isReading && !asked.isShown ? (
    <RoomCardsScreen
      asked={asked}
      boardButton={boardButton}
      isTest={playing.set.testId !== undefined}
      of={room.students.filter(({ isAway }) => !isAway).length}
      onBack={() => {
        setReadingId(null);
        setLeftId(asked.questionId);
      }}
      onMove={onMove}
      question={question}
      students={room.students}
    />
  ) : (
    <QuestionScreen onRead={() => setReadingId(asked.questionId)} {...playing} />
  );
}

/** Asking a whole class, from picking the questions to how it went, on one phone and with or without a signal. */
export function RoomScreen({
  isKept = false,
  room: opened,
}: {
  isKept?: boolean;
  room: RoomToAsk;
}) {
  const { isRead, phone, setRunId } = useOpenRoom(opened);
  const [code, setCode] = useState<string | null>(null);
  const [isBoardHere, setIsBoardHere] = useState(false);
  const { room, run } = phone ?? { room: opened, run: null };
  const { set } = room;
  const of = room.students.filter(({ isAway }) => !isAway).length;

  useSendRooms({ saved: run?.asked.filter(({ isShown }) => isShown).length ?? 0 });

  useBoardSender({
    classSubjectId: room.classSubjectId,
    isOpen: code !== null,
    wish: run && set ? toBoardWish({ isSaved: listToSave(run).length === 0, of, run, set }) : null,
  });

  const start = (made: RoomRun) => {
    putRoom({ room, run: made } satisfies PhoneRoom);
    setRunId(made.id);
  };

  const boardButton = (
    <OpenBoard
      classSubjectId={room.classSubjectId}
      code={code}
      onCode={setCode}
      onHere={run ? () => setIsBoardHere(true) : null}
    />
  );

  if (!isRead) {
    return <TaskFrame exitHref={getClassPath(opened.classId)}>{null}</TaskFrame>;
  }

  if (!run || !set) {
    return <RoomStart boardButton={boardButton} isKept={isKept} onStart={start} room={room} />;
  }

  const asked = getCurrent(run);
  const question = findQuestion(set, asked?.questionId);

  if (run.isOver || !asked || !question) {
    return (
      <RoomEnd
        classId={room.classId}
        isKept={isKept}
        isWaiting={listToSave(run).length > 0}
        onAgain={() => setRunId(null)}
        run={run}
        set={set}
      />
    );
  }

  return (
    <RoomPlay
      asked={asked}
      boardButton={boardButton}
      hasBoard={code !== null}
      isBoardHere={isBoardHere}
      onLeaveBoard={() => setIsBoardHere(false)}
      onMove={(move) => moveRoom(run.id, move)}
      question={question}
      room={room}
      run={run}
      set={set}
    />
  );
}
