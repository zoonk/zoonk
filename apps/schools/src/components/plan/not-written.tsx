"use client";

import { useLookAgain } from "@/lib/use-look-again";
import { type ItemWait } from "@zoonk/core/schools/library/library-contract";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";

/** `isWriting`: something for the class to write comes with it too. */
export function useWaitWords(): (
  wait: ItemWait,
  isWriting?: boolean,
) => { more: string; title: string } {
  const t = useExtracted();

  const notYet = t({
    description: "Nobody has written the class for this official code yet.",
    message: "Not written yet",
  });

  return (wait, isWriting = false) => {
    switch (wait.kind) {
      case "writing":
        return {
          more: t("It takes about 10 minutes, and shows up here by itself."),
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
      case "needsPlan":
        return {
          more: t("We write it once your school picks a plan. You can still plan it."),
          title: notYet,
        };
      case "notWritten": {
        const asSoon = isWriting
          ? t(
              "Zoonk writes the lesson plan, an activity, a worksheet and something for the class to write. It takes about 10 minutes.",
            )
          : t(
              "Zoonk writes the lesson plan, an activity and a worksheet. It takes about 10 minutes.",
            );

        return { more: asSoon, title: notYet };
      }
      default:
        return wait.kind satisfies never;
    }
  };
}

/** Nobody has written it yet, or somebody is. It says what happens next, once, and ends with what starts it. */
export function NotWritten({
  children,
  isWriting,
  wait,
}: {
  /** What a teacher presses to have it written, where they can. */
  children?: React.ReactNode;
  isWriting: boolean;
  wait: ItemWait;
}) {
  const { more, title } = useWaitWords()(wait, isWriting);
  useLookAgain(wait.kind === "writing");

  return (
    <div className="bg-muted/60 max-w-column flex flex-col gap-5 rounded-2xl p-5">
      <div className="flex flex-col gap-1" role="status">
        <p className="flex items-center gap-2.5 text-base font-medium">
          {wait.kind === "writing" && <Spinner aria-hidden="true" className="size-4" />}
          {title}
        </p>
        <p className="text-muted-foreground text-sm leading-6">{more}</p>
      </div>
      {children}
    </div>
  );
}
