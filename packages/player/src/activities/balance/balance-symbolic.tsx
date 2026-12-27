"use client";
import { useExtracted } from "next-intl";
import { z } from "zod";
import { NotQuite } from "../../components/not-quite";
import { ActivitySelectGrid, ActivitySelectGridItem } from "../_components/activity-select-grid";
import { usePracticeProgress } from "../_sandbox/practice-hints";
import { usePracticeState } from "../_utils/use-practice-state";
import { BalanceEquation } from "./balance-equation";

const reachedSchema = z.int().nonnegative();
const hintSchema = z.string().nullable();

type SymbolicStep = { equation: string; move: string };
type WrongMove = { hint: string; move: string };

function moveChoices(
  step: SymbolicStep,
  wrongMoves: readonly WrongMove[],
  index: number,
): string[] {
  const moves = [
    step.move,
    ...wrongMoves.map((wrong) => wrong.move).filter((move) => move !== step.move),
  ];

  const shift = index % moves.length;

  return [...moves.slice(shift), ...moves.slice(0, shift)];
}

export function BalanceSymbolic({
  disabled,
  onSolved,
  start,
  steps,
  wrongMoves,
}: {
  disabled: boolean;
  onSolved: () => void;
  start: string;
  steps: readonly SymbolicStep[];
  wrongMoves: readonly WrongMove[];
}) {
  const t = useExtracted();
  const [reached, setReached] = usePracticeState("reached", reachedSchema, 0);
  const [hint, setHint] = usePracticeState<string | null>("hint", hintSchema, null);
  const current = steps[reached - 1]?.equation ?? start;
  const next = steps[reached];

  usePracticeProgress(reached, Boolean(hint));

  function handlePick(move: string) {
    if (!next) {
      return;
    }

    if (move !== next.move) {
      setHint(wrongMoves.find((wrong) => wrong.move === move)?.hint ?? null);
      return;
    }

    setHint(null);
    setReached(reached + 1);

    if (reached + 1 === steps.length) {
      onSolved();
    }
  }

  return (
    <div className="flex flex-col gap-3" data-slot="balance-symbolic">
      <BalanceEquation aria-live="polite">{current}</BalanceEquation>

      {next && !disabled && (
        <ActivitySelectGrid columns={1} label={t("Pick the next move")}>
          {moveChoices(next, wrongMoves, reached).map((move) => (
            <ActivitySelectGridItem isSelected={false} key={move} onToggle={() => handlePick(move)}>
              {move}
            </ActivitySelectGridItem>
          ))}
        </ActivitySelectGrid>
      )}

      {hint && (
        <p aria-live="polite" className="text-sm leading-snug">
          <NotQuite reason={hint} />
        </p>
      )}
    </div>
  );
}
