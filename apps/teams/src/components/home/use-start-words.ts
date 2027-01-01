import { useExtracted } from "next-intl";

export function useStartWords() {
  const t = useExtracted();

  return (isStarted: boolean): string =>
    isStarted
      ? t("Continue")
      : t({
          description: "[start-button] Begins an activity, lesson, goal, or other learning flow.",
          message: "Start",
        });
}
