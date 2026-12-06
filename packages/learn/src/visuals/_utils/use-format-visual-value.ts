import { useFormatNumber } from "../../_utils/use-format-number";

export function useFormatVisualValue() {
  const format = useFormatNumber();

  return (value: number, options?: { grouping?: boolean; unit?: string }) =>
    format(value, { ...options, maximumFractionDigits: 2 });
}
