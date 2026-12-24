"use client";

import { useAwake } from "@/camera/use-awake";
import { SchoolLink } from "@/components/app/school-link";
import { type BoardLesson } from "@zoonk/core/schools/room/board-lesson";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { LessonScreenView } from "@zoonk/player/lesson/lesson-screen-view";
import { Button } from "@zoonk/ui/components/button";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { OpenBoard } from "./open-board";
import { RoomBoardView } from "./room-board";
import { useBoardSender } from "./use-room-sync";

/** The teacher's phone turning a lesson's screens, and the class's board following it. */
export function ShowLesson({
  classSubjectId,
  shown: { classId, className, lesson, version },
}: {
  classSubjectId: string;
  shown: BoardLesson;
}) {
  const t = useExtracted();
  const router = useRouter();
  const [at, setAt] = useState(0);
  const [code, setCode] = useState<string | null>(null);
  const [isBoardHere, setIsBoardHere] = useState(false);
  const { steps } = lesson;
  const exit = `/classes/${classId}/ask` as const;
  const isLast = at === steps.length - 1;
  const screen = { ...lesson, steps: steps.slice(at, at + 1) };

  useAwake(isBoardHere);

  useBoardSender({
    classSubjectId,
    isOpen: code !== null,
    wish: { at, lessonId: lesson.id, version },
  });

  const actions = (
    <>
      <Button disabled={at === 0} onClick={() => setAt(at - 1)} size="xl" variant="outline">
        <TaskActionLabel>{t("Back")}</TaskActionLabel>
      </Button>
      <EnterButton onClick={() => (isLast ? router.push(exit) : setAt(at + 1))}>
        <TaskActionLabel>
          {isLast
            ? t({
                description: "[button] Leaves a finished lesson for the Today page.",
                message: "Done",
              })
            : t({
                description:
                  "[navigation-action] Goes to the next one of a list, a class or a lesson.",
                message: "Next",
              })}
        </TaskActionLabel>
      </EnterButton>
    </>
  );

  if (isBoardHere) {
    return (
      <RoomBoardView
        actions={actions}
        board={{
          answer: null,
          answered: 0,
          at,
          className,
          goal: null,
          length: steps.length,
          of: 0,
          question: null,
          race: null,
          screen,
          step: null,
          turn: 0,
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
      exitHref={exit}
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
        label: t("Lesson"),
        segments: steps.map((step, index) => {
          if (index === at) {
            return "current";
          }

          return index < at ? "done" : "ahead";
        }),
        value: ((at + 1) / steps.length) * 100,
      }}
    >
      <LessonScreenView lesson={screen} linkComponent={SchoolLink} />
    </TaskFrame>
  );
}
