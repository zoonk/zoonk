import { useExtracted } from "next-intl";

/** The button of what somebody opens to read: an answer, a draft. */
export function useReadWords(): string {
  const t = useExtracted();

  return t({
    description: "[navigation-action] A button. Opens an answer or a draft to read.",
    message: "Read it",
  });
}
