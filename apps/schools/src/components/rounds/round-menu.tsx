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
import {
  CalendarDaysIcon,
  EraserIcon,
  ListIcon,
  PencilIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { TextField } from "../app/text-field";
import { MoveLastDay } from "./round-days";
import { RoundTestsSheet } from "./round-tests-sheet";
import { useRoundReasons } from "./use-round-reasons";

const MAX_TITLE = 120;

function RenameRound({
  onClose,
  round: { id: roundId, title: before },
}: {
  onClose: () => void;
  round: RoundPage["round"];
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useRoundReasons());
  const [title, setTitle] = useState(before);

  return (
    <FormSheet
      busy={pending}
      canSave={title.trim().length > 0}
      onClose={onClose}
      onSubmit={() =>
        change(
          () => changeRoundAction({ change: { kind: "title", title: title.trim() }, roundId }),
          { onDone: onClose },
        )
      }
      title={t("Rename the test")}
    >
      <TextField
        autoComplete="off"
        autoFocus
        label={t("Title")}
        maxLength={MAX_TITLE}
        onChange={setTitle}
        value={title}
      />
    </FormSheet>
  );
}

/** What's rarer than its days, its schools and its questions, while it's being made. */
export function DraftRoundMenu({ round }: { round: RoundPage["round"] }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange(useRoundReasons());
  const [isRenaming, setIsRenaming] = useState(false);
  const { id: roundId, isFromBefore, tests } = round;

  return (
    <>
      <TaskHeaderMenu>
        <DropdownMenuItem onClick={() => setIsRenaming(true)}>
          <PencilIcon aria-hidden="true" />
          {t("Rename")}
        </DropdownMenuItem>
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
        <DropdownMenuItem
          disabled={pending}
          onClick={() =>
            change(() => dropRoundAction(roundId), { onDone: () => router.push("/results") })
          }
        >
          <Trash2Icon aria-hidden="true" />
          {t("Delete")}
        </DropdownMenuItem>
      </TaskHeaderMenu>
      {isRenaming && <RenameRound onClose={() => setIsRenaming(false)} round={round} />}
    </>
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
