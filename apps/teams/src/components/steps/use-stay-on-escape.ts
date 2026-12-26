import { useEscapeCancel } from "@zoonk/ui/hooks/use-keyboard";

/** Esc leaves a page without a word, so it does nothing while that would lose something. The way back still leaves. */
export function useStayOnEscape(holdsWork: boolean): void {
  useEscapeCancel(() => null, { enabled: holdsWork });
}
