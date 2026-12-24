"use client";
import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { z } from "zod";
import { NotQuite } from "../../components/not-quite";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { usePracticeProgress } from "../_sandbox/practice-hints";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { BalanceControls } from "./balance-controls";
import { BalanceEquation } from "./balance-equation";
import {
  type BalanceMove,
  type BalanceState,
  applyMove,
  canDrawBlocks,
  isolatedValue,
  parseBalance,
  reachedSteps,
  solveBalance,
  splitGroups,
  tiltDegrees,
} from "./balance-model";
import { BalanceScale } from "./balance-scale";
import { BalanceSteps } from "./balance-steps";
import { BalanceSymbolic } from "./balance-symbolic";
import { useBalanceSteps, useEquationText } from "./use-balance-steps";

const panSchema = z.object({ units: z.number(), x: z.number() });
const balanceSchema = z.object({ left: panSchema, right: panSchema });
const currentSchema = balanceSchema;
const historySchema = z.array(balanceSchema);
const wrongMovesSchema = z.int().nonnegative();

type BalanceProps = ActivityRendererProps<"balance">;
type Fields = BalanceProps["content"]["fields"];

function balanceObjects(fields: Fields) {
  const unknown = fields.objects.find((object) => object.symbol === fields.variable) ?? {
    label: fields.variable,
    symbol: fields.variable,
  };

  const unit = fields.objects.find((object) => object.symbol !== fields.variable) ?? {
    label: "1",
    symbol: "1",
  };

  return { unit, unknown };
}

function BlockBalance({
  fields,
  isChecked,
  isStill,
  onAnswerChange,
  solution,
  start,
}: {
  fields: Fields;
  isChecked: boolean;
  isStill: boolean;
  onAnswerChange: BalanceProps["onAnswerChange"];
  solution: number;
  start: BalanceState;
}) {
  const t = useExtracted();
  const format = useFormatNumber();
  const objects = balanceObjects(fields);
  const toText = useEquationText(objects.unknown.symbol);
  const space = useSentenceSpace();
  const [history, setHistory] = usePracticeState<BalanceState[]>("history", historySchema, []);
  const [current, setCurrent] = usePracticeState("current", currentSchema, start);
  const [wrongMoves, setWrongMoves] = usePracticeState("wrongMoves", wrongMovesSchema, 0);
  const tilt = tiltDegrees(current, solution);
  const sides = toText(current);

  const steps = useBalanceSteps(fields);

  const reached = reachedSteps({
    current,
    history,
    solution,
    steps: steps.map((step) => step.state),
  });

  usePracticeProgress(reached, wrongMoves > 0);

  function update(next: BalanceState, previous: BalanceState[]) {
    setCurrent(next);
    setHistory(previous);
    const value = isolatedValue(next);
    onAnswerChange(value === null ? null : { kind: "numeric", value });
  }

  function handleMove(move: BalanceMove) {
    const next = applyMove(current, move);

    if (tiltDegrees(next, solution) !== 0 && tilt === 0) {
      setWrongMoves(wrongMoves + 1);
    }

    update(next, [...history, current]);
  }

  const hint = fields.hints[(wrongMoves - 1 + fields.hints.length) % fields.hints.length]?.hint;
  const relation = tilt === 0 ? "=" : "≠";

  return (
    <>
      <BalanceScale
        formatUnits={(value) => format(value)}
        frame={start}
        heavierLabel={t("Heavier")}
        state={current}
        symbol={objects.unknown.symbol}
        tilt={tilt}
      />

      <BalanceEquation aria-hidden="true">
        <span>{sides.left}</span>
        <span className={cn(tilt !== 0 && "text-destructive-text")}>{relation}</span>
        <span>{sides.right}</span>
      </BalanceEquation>

      {tilt !== 0 && hint && (
        <p aria-live="polite" className="text-sm leading-snug">
          <NotQuite reason={hint} />
        </p>
      )}

      {!isStill && (
        <>
          <BalanceControls
            canUndo={history.length > 0}
            isLocked={isChecked}
            objects={objects}
            onMove={handleMove}
            onUndo={() => update(history.at(-1) ?? start, history.slice(0, -1))}
            splitGroups={tilt === 0 ? splitGroups(current) : null}
            state={current}
          />

          <BalanceSteps reached={reached} steps={steps} />
        </>
      )}

      <ActivityTextAlternative>
        {t("A balance. Left pan: {left}. Right pan: {right}.", sides)}
        {space}
        {tilt === 0 ? t("The pans are level.") : null}
        {tilt > 0 ? t("The right pan is heavier.") : null}
        {tilt < 0 ? t("The left pan is heavier.") : null}
      </ActivityTextAlternative>
    </>
  );
}

export function BalanceActivity({
  content,
  labelId,
  onAnswerChange,
  phase,
  preview = false,
}: BalanceProps) {
  const { fields } = content;
  const start = parseBalance(fields.equation, fields.variable);
  const solution = start ? solveBalance(start) : null;
  const isChecked = phase === "checked";
  const toText = useEquationText(fields.variable);
  const steps = useBalanceSteps(fields);

  if (start && solution !== null && canDrawBlocks(start, solution)) {
    return (
      <ActivityCanvas labelId={labelId}>
        <BlockBalance
          fields={fields}
          isChecked={isChecked}
          isStill={preview}
          onAnswerChange={onAnswerChange}
          solution={solution}
          start={start}
        />
      </ActivityCanvas>
    );
  }

  const last = steps.at(-1)?.state;
  const answer = last ? isolatedValue(last) : null;
  const startText = start ? toText(start) : fields.equation;

  return (
    <ActivityCanvas labelId={labelId}>
      <BalanceSymbolic
        disabled={isChecked}
        onSolved={() => onAnswerChange(answer === null ? null : { kind: "numeric", value: answer })}
        start={`${startText.left} = ${startText.right}`}
        steps={steps}
        wrongMoves={fields.hints}
      />
    </ActivityCanvas>
  );
}
