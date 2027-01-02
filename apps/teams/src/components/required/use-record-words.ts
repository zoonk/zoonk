import { useExtracted } from "next-intl";

/** What the button that keeps who was taught says, where no course of ours teaches it. */
export function useRecordWords(): (training: { isInPerson: boolean }) => string {
  const t = useExtracted();

  return ({ isInPerson }) =>
    isInPerson
      ? t({
          description:
            "Opens the page where somebody records a training a person taught in a room: the day, the place and who was there.",
          message: "Record a class",
        })
      : t({
          description:
            "Row that opens the page where somebody records who took a training outside Zoonk.",
          message: "Record who took it",
        });
}
