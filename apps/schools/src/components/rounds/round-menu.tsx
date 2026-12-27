"use client";

import {
  changeRoundAction,
  dropRoundAction,
  takeBackRoundAction,
} from "@/lib/rounds/round-actions";
import { useChange } from "@/lib/use-change";
import { type RoundPage } from "@zoonk/core/schools/rounds/get-round";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { CalendarDaysIcon, EraserIcon, ListIcon, Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { DraftTestMenu } from "../tests/draft-test-menu";
import { MoveLastDay } from "./round-days";
import { RoundTestsSheet } from "./round-tests-sheet";
import { useRoundReasons } from "./use-round-reasons";

/** What's rarer than its days, its schools and its questions, while it's being made. */
export function DraftRoundMenu({ round }: { round: RoundPage["round"] }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange(useRoundReasons());
  const { id: roundId, isFromBefore, tests } = round;

  return (
    <DraftTestMenu
      busy={pending}
      onDelete={() =>
        change(() => dropRoundAction(roundId), { onDone: () => router.push("/results") })
      }
      onRename={(title, done) =>
        change(() => changeRoundAction({ change: { kind: "title", title }, roundId }), done)
      }
      title={round.title}
    >
      {isFromBefore && tests.length > 0 && (
        <DropdownMenuItem
          disabled={pending}
          onClick={() =>
            change(() => changeRoundAction({ change: { kind: "startOver" }, roundId }))
          }
        >
          <EraserIcon aria-hidden="true" />
          {t({
            description:
              "[button] Takes out every question a test got from the one before it, to pick new ones.",
            message: "Start empty",
          })}
        </DropdownMenuItem>
      )}
    </DraftTestMenu>
  );
}

/** Once classes have it: its questions, another last day, and taking it back while none of them does. */
export function GivenRoundMenu({ page }: { page: RoundPage }) {
  const t = useExtracted();
  const { change, pending } = useChange(useRoundReasons());
  const [open, setOpen] = useState<"day" | "tests" | null>(null);
  const { progress, round } = page;
  const close = () => setOpen(null);

  return (
    <>
      <TaskHeaderMenu>
        <DropdownMenuItem onClick={() => setOpen("tests")}>
          <ListIcon aria-hidden="true" />
          {t({ description: "[question-label] The questions of a test.", message: "Questions" })}
        </DropdownMenuItem>
        {round.mayChange && !round.isOver && (
          <DropdownMenuItem onClick={() => setOpen("day")}>
            <CalendarDaysIcon aria-hidden="true" />
            {t("Move the last day")}
          </DropdownMenuItem>
        )}
        {round.mayChange && !progress?.hasStarted && !round.isOver && (
          <DropdownMenuItem
            disabled={pending}
            onClick={() => change(() => takeBackRoundAction(round.id))}
          >
            <Undo2Icon aria-hidden="true" />
            {t({
              description: "[button] Undoes giving a test, while no class has it.",
              message: "Take it back",
            })}
          </DropdownMenuItem>
        )}
      </TaskHeaderMenu>
      {open === "day" && <MoveLastDay onClose={close} round={round} />}
      {open === "tests" && <RoundTestsSheet onClose={close} page={page} />}
    </>
  );
}
