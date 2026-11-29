import { useFirstValue } from "./use-first-value";

export function useMountTime(): Date {
  return useFirstValue(() => new Date());
}
