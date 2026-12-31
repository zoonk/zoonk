"use client";

import { useLookAgain } from "@/lib/use-look-again";
import { type ItemWait, type LibraryItem } from "@zoonk/core/schools/library/library-contract";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";

/** A class whose plan is on its way: what it will be, for whom, and where to find it. It turns into the plan here. */
export function MakingPlan({ item, line }: { item: LibraryItem; line: React.ReactNode }) {
  const t = useExtracted();
  useLookAgain(true);

  return (
    <CoverShelf>
      <SchoolCover
        ground="unwritten"
        line={line}
        note={
          <span className="text-foreground text-base font-medium" role="status">
            {t({
              description: "A class's plan is being written. Today is the app's first page.",
              message: "We’re making it. You’ll find it on Today.",
            })}
          </span>
        }
        picture={item.picture ?? getKindPicture("lesson")}
        title={item.title}
      />
    </CoverShelf>
  );
}

/** Why there's none of ours, where a teacher could wait for one. A school's own topic never has one. */
export function useWaitWords(wait: ItemWait | null): string | null {
  const t = useExtracted();

  const words: Partial<Record<ItemWait["kind"], string>> = {
    needsPlan: t("We make it once your school picks a plan."),
    stopped: t("It didn’t pass our checks, so we’re looking at it."),
    tooYoung: t("We don’t write for this age yet."),
  };

  return (wait && words[wait.kind]) ?? null;
}

export function WaitLine({ wait }: { wait: ItemWait }) {
  const words = useWaitWords(wait);
  return words && <p className="text-muted-foreground text-base">{words}</p>;
}
