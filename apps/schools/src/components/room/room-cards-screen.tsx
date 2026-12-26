"use client";

import {
  type AskedQuestion,
  type RoomMove,
  type RoomQuestion,
  type RoomStudent,
  countAnswered,
  countBars,
} from "@/lib/room/room-run";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { ChevronLeftIcon, PointerIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { RoomCamera } from "./room-camera";
import { TapStudents } from "./tap-students";
import { type ShownChoice, useChoices } from "./use-choices";

/** Who hasn't answered yet, each a tap away from the teacher answering for them. */
function StillToAnswer({
  onPick,
  students,
}: {
  onPick: (enrollmentId: string) => void;
  students: readonly RoomStudent[];
}) {
  const t = useExtracted();

  return (
    <ul
      aria-label={t("Not answered yet")}
      className="scroll-fade-x -mx-4 flex h-10 scrollbar-none gap-1.5 overflow-x-auto px-4 landscape:h-auto landscape:min-h-10 landscape:flex-1 landscape:flex-wrap landscape:content-start landscape:overflow-y-auto"
    >
      {students.map(({ enrollmentId, name }) => (
        <li className="shrink-0" key={enrollmentId}>
          <Button
            aria-label={name.full}
            className="rounded-full"
            onClick={() => onPick(enrollmentId)}
            variant="outline"
          >
            {name.short}
          </Button>
        </li>
      ))}
    </ul>
  );
}

function RoomBars({ bars, choices }: { bars: readonly number[]; choices: readonly ShownChoice[] }) {
  const most = Math.max(1, ...bars);

  return (
    <ol className="flex flex-col gap-1.5">
      {choices.map(({ letter }, index) => (
        <li className="flex items-center gap-3 text-sm font-medium" key={letter}>
          <span className="w-4">{letter}</span>
          <span className="bg-surface-3 h-2 flex-1 overflow-hidden rounded-full">
            <span
              className="bg-foreground/45 block h-full rounded-full transition-[width] motion-reduce:transition-none"
              style={{ width: `${((bars[index] ?? 0) / most) * 100}%` }}
            />
          </span>
          <span className="w-6 text-end tabular-nums">{bars[index]}</span>
        </li>
      ))}
    </ol>
  );
}

/** The room through the phone: whose cards are read, how many, and what they say as a whole. Never who said what. */
export function RoomCardsScreen({
  asked,
  boardButton,
  isTest,
  of,
  onBack,
  onMove,
  question,
  students,
}: {
  asked: AskedQuestion;
  boardButton: React.ReactNode;
  /** Its answers are saved and never shown. */
  isTest: boolean;
  of: number;
  onBack: () => void;
  onMove: (move: RoomMove) => void;
  question: RoomQuestion;
  students: readonly RoomStudent[];
}) {
  const t = useExtracted();
  const choices = useChoices(question);
  const bars = countBars({ asked, question });
  const answered = countAnswered(asked);
  /** The sheet of the whole class, on nobody yet or on one student. */
  const [tapping, setTapping] = useState<{ id: string | null } | null>(null);

  return (
    <div
      className="bg-background flex h-dvh flex-col overflow-hidden landscape:flex-row"
      data-slot="room-cards"
    >
      <div className="relative min-h-0 min-w-0 flex-1">
        <RoomCamera
          answeredIds={new Set(Object.keys(asked.answers))}
          className="size-full"
          isOn={tapping === null}
          most={choices.length}
          onRead={(answers) => {
            const at = new Date().toISOString();

            answers.forEach(({ choice, enrollmentId }) =>
              onMove({ at, choice, enrollmentId, kind: "answer", via: "card" }),
            );
          }}
          round={asked.questionId}
          students={students}
        />
        <div className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] flex justify-between">
          <Button
            aria-label={t("See the question")}
            className="rounded-full bg-black/55 text-white hover:bg-black/70 hover:text-white"
            onClick={onBack}
            size="icon-lg"
            variant="ghost"
          >
            <ChevronLeftIcon aria-hidden="true" className="rtl:rotate-180" />
          </Button>
          <span className="rounded-full bg-black/55 text-white [&_button]:rounded-full">
            {boardButton}
          </span>
        </div>
      </div>
      <div className="flex shrink-0 flex-col landscape:w-72 lg:landscape:w-96">
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 px-4 pt-4">
          <div className="flex items-center justify-between gap-3">
            <span aria-live="polite">
              <BigQuantity>
                {t({
                  description: "How many students answered, of how many in the class.",
                  message: "{here, number} of {of, number}",
                  values: { here: answered, of },
                })}
              </BigQuantity>
            </span>
            <Button
              aria-label={t({
                description: "[button] A teacher taps the answer of a student who has no card.",
                message: "Tap a student",
              })}
              onClick={() => setTapping({ id: null })}
              size="icon-lg"
              variant="outline"
            >
              <PointerIcon aria-hidden="true" />
            </Button>
          </div>
          {!isTest && <RoomBars bars={bars} choices={choices} />}
          <StillToAnswer
            onPick={(id) => setTapping({ id })}
            students={students.filter(
              ({ enrollmentId, isAway }) => !isAway && !(enrollmentId in asked.answers),
            )}
          />
        </main>
        <TaskActionBar>
          <TaskActions>
            <EnterButton
              className="w-full"
              disabled={answered === 0}
              onClick={() => onMove({ kind: "show" })}
              size="lg"
            >
              {isTest ? t("Save the answers") : t("Show the answer")}
            </EnterButton>
          </TaskActions>
        </TaskActionBar>
      </div>
      {tapping && (
        <TapStudents
          asked={asked}
          onAnswer={({ choice, enrollmentId }) =>
            onMove({
              at: new Date().toISOString(),
              choice,
              enrollmentId,
              kind: "answer",
              via: "tap",
            })
          }
          onClose={() => setTapping(null)}
          question={question}
          startId={tapping.id}
          students={students}
        />
      )}
    </div>
  );
}
