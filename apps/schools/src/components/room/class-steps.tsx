"use client";

import { useAwake } from "@/camera/use-awake";
import { type BoardWish } from "@/lib/room/board-wish";
import { type RoomBoard } from "@zoonk/core/schools/room/board";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Volume2Icon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { OpenBoard } from "./open-board";
import { RoomBoardView } from "./room-board";
import { useBoardSender } from "./use-room-sync";

/** The teacher's phone going through a lesson or a planned class a step at a time, with the class's board following. */
export function ClassSteps({
  at,
  board,
  children,
  heard,
  className,
  classSubjectId,
  doneHref,
  exitHref,
  label,
  length,
  onAt,
  wish,
}: {
  at: number;
  /** What this step shows the class. */
  board: Pick<RoomBoard, "screen" | "step">;
  /** What the teacher has in hand. `turn` is null while a board elsewhere speaks, so two never do. */
  children: React.ReactNode | ((turn: number | null) => React.ReactNode);
  /** A screen that's said aloud, with what its two more buttons do. */
  heard?: {
    onAgain: () => void;
    /** Null on a screen that asks nothing, or whose answer is there already. */
    onAnswer: (() => void) | null;
    right: number | null;
    said: number;
  };
  className: string;
  classSubjectId: string;
  doneHref: Parameters<ReturnType<typeof useRouter>["push"]>[0];
  exitHref: string;
  label: string;
  length: number;
  onAt: (at: number) => void;
  /** The same step, as a board elsewhere asks for it. */
  wish: BoardWish;
}) {
  const t = useExtracted();
  const router = useRouter();
  const [code, setCode] = useState<string | null>(null);
  const [isBoardHere, setIsBoardHere] = useState(false);
  const isLast = at === length - 1;

  useAwake(true);
  useBoardSender({ classSubjectId, isOpen: code !== null, wish });

  const next = isLast
    ? t({ description: "[button] Leaves a finished lesson for the Today page.", message: "Done" })
    : t({
        description: "[navigation-action] Goes to the next one of a list, a class or a lesson.",
        message: "Next",
      });

  const actions = (
    <>
      {heard && (
        <Button aria-label={t("Listen again")} onClick={heard.onAgain} size="xl" variant="outline">
          <Volume2Icon aria-hidden="true" className="size-6" />
        </Button>
      )}
      <Button disabled={at === 0} onClick={() => onAt(at - 1)} size="xl" variant="outline">
        <TaskActionLabel>{t("Back")}</TaskActionLabel>
      </Button>
      <EnterButton
        onClick={heard?.onAnswer ?? (() => (isLast ? router.push(doneHref) : onAt(at + 1)))}
      >
        <TaskActionLabel>{heard?.onAnswer ? t("Show the answer") : next}</TaskActionLabel>
      </EnterButton>
    </>
  );

  if (isBoardHere) {
    return (
      <RoomBoardView
        actions={actions}
        board={{
          ...board,
          answer: heard && heard.right !== null ? { bars: null, right: heard.right } : null,
          answered: 0,
          at,
          className,
          goal: null,
          length,
          of: 0,
          question: null,
          race: null,
          turn: heard?.said ?? 0,
          until: 0,
        }}
        exit={
          <Button
            aria-label={t("Leave the big screen")}
            onClick={() => setIsBoardHere(false)}
            size="icon-lg"
            variant="ghost"
          >
            <XIcon aria-hidden="true" />
          </Button>
        }
      />
    );
  }

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={<TaskActions>{actions}</TaskActions>}
      headerEnd={
        <OpenBoard
          classSubjectId={classSubjectId}
          code={code}
          onCode={setCode}
          onHere={() => setIsBoardHere(true)}
        />
      }
      progress={{
        label,
        segments: Array.from({ length }, (_, index) => {
          if (index === at) {
            return "current";
          }

          return index < at ? "done" : "ahead";
        }),
        value: ((at + 1) / length) * 100,
      }}
    >
      {typeof children === "function"
        ? children(code === null ? (heard?.said ?? 0) : null)
        : children}
    </TaskFrame>
  );
}
