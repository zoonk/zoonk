import { useFormatNumber } from "../../_utils/use-format-number";
import { visualValueNumberOptions } from "./visual-value-number-options";

export function useFormatVisualValue() {
  const format = useFormatNumber();

  return (value: number, options?: { grouping?: boolean; unit?: string }) =>
    format(value, { ...options, ...visualValueNumberOptions(value) });
}
