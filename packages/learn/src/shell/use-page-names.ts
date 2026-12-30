import { useExtracted } from "next-intl";

/** The app's own pages, by the one name each has in its tab, in a way back and as a title. */
export function usePageNames() {
  const t = useExtracted();

  return {
    learn: t({
      description: "The name of the app's home, where the learner's next lesson is. A verb.",
      id: "learnPage",
      message: "Learn",
    }),
    practice: t({
      description:
        "[noun] The name of the app's page that lists what to practice: mistakes, mock exams, calls and past lessons.",
      id: "practicePage",
      message: "Practice",
    }),
    stages: t("All stages"),
  };
}
