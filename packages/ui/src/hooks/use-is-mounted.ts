import { useBrowserValue } from "./use-browser-value";

export function useIsMounted() {
  return useBrowserValue(
    () => true,
    () => false,
  );
}
