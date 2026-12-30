"use client";

import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type PictureProblem } from "./use-pictures";

/** Why a picture didn't get to us, with what to do about it. */
export function PictureProblemNote({
  onAgain,
  problem,
}: {
  onAgain: () => void;
  problem: PictureProblem;
}) {
  const t = useExtracted();

  const words: Record<PictureProblem, string> = {
    failed: t("This picture didn’t get through."),
    limited: t("That’s enough pictures for today. Add this one tomorrow."),
    subscriptionNeeded: t("This change takes a subscription."),
    tooSmall: t("That picture is too small to look sharp. Choose a larger one."),
    unreadable: t("We couldn’t open that picture. Try a PNG or JPEG."),
  };

  return (
    <div className="flex items-center justify-between gap-3" role="alert">
      <p className="text-destructive-text text-sm">{words[problem]}</p>
      {problem === "failed" && (
        <Button onClick={onAgain} size="sm" variant="outline">
          {t("Try again")}
        </Button>
      )}
    </div>
  );
}
