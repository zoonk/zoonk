"use client";

import { useLookAgain } from "@/lib/use-look-again";
import { type ItemWait } from "@zoonk/core/schools/library/library-contract";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useExtracted } from "next-intl";

/** `isWriting`: something for the class to write comes with it too. */
export function useWaitWords(): (
  wait: ItemWait,
  isWriting?: boolean,
) => { more: string; title: string } {
  const t = useExtracted();
  const formatDay = useFormatIsoDate();

  const notYet = t({
    description: "Nobody has written the class for this official code yet.",
    message: "Not written yet",
  });

  return (wait, isWriting = false) => {
    switch (wait.kind) {
      case "writing":
        return {
          more: t("Today tells you when it’s ready."),
          title: t({ description: "Zoonk is writing this class.", message: "Being written" }),
        };
      case "stopped":
        return {
          more: t("It didn’t pass our checks, so we’re looking at it."),
          title: t({
            description: "A class that isn't good enough to give.",
            message: "Not ready",
          }),
        };
      case "own":
        return { more: t("It’s your school’s own. You can still plan it."), title: notYet };
      case "tooYoung":
        return {
          more: t("We don’t write for this age yet. You can still plan it."),
          title: notYet,
        };
      case "noneLeft":
        return {
          more: t(
            "Your school has used this year’s new lesson plans. You can still plan this one.",
          ),
          title: notYet,
        };
      case "notWritten": {
        const asSoon = isWriting
          ? t(
              "We write the lesson plan, an activity, a worksheet and something for the class to write as soon as you plan it.",
            )
          : t("We write the lesson plan, an activity and a worksheet as soon as you plan it.");

        return {
          more: wait.opensOn
            ? t("Plan it, and we write it from {day}.", {
                day: formatDay(wait.opensOn, "sentence"),
              })
            : asSoon,
          title: notYet,
        };
      }
      default:
        return wait satisfies never;
    }
  };
}

/** Nobody has written it yet, or somebody is. It says what happens next, once. */
export function NotWritten({ isWriting, wait }: { isWriting: boolean; wait: ItemWait }) {
  const { more, title } = useWaitWords()(wait, isWriting);
  useLookAgain(wait.kind === "writing");

  return (
    <div className="bg-muted/60 flex flex-col gap-1 rounded-2xl p-5" role="status">
      <p className="text-base font-medium">{title}</p>
      <p className="text-muted-foreground text-sm leading-6">{more}</p>
    </div>
  );
}
