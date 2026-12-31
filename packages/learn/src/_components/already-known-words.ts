import { useExtracted } from "next-intl";

/** Read aloud right after a lesson's or a stage's title. */
export function useAlreadyKnownWords(): string {
  const t = useExtracted();

  return t({
    description:
      "Read aloud after a lesson's title in today's list: a test showed the learner already knows it.",
    message: ", already known",
  });
}
