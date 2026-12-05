import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { type ActivityRendererProps } from "../activity-renderer";
import { type BalanceState, panText, parseBalance } from "./balance-model";

export function useEquationText(symbol: string) {
  const format = useFormatNumber();

  return (state: BalanceState) => ({
    left: panText(state.left, symbol, (value) => format(value)),
    right: panText(state.right, symbol, (value) => format(value)),
  });
}

export function useBalanceSteps(fields: ActivityRendererProps<"balance">["content"]["fields"]) {
  const toText = useEquationText(fields.variable);

  return fields.steps.map((step) => {
    const state = parseBalance(step, fields.variable);
    const text = state ? toText(state) : step;

    return { equation: `${text.left} = ${text.right}`, move: step.move, state };
  });
}
