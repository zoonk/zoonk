"use client";

import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { takeBackAction } from "./practice-actions";
import { usePracticeAction } from "./use-practice-action";

export function TakeBackButton({ company, shownId }: { company: string; shownId: string }) {
  const t = useExtracted();
  const take = usePracticeAction();

  return (
    <Button
      busy={take.isBusy}
      className="self-start"
      onClick={() => take.run(() => takeBackAction({ company, shownId }))}
      variant="outline"
    >
      {t({
        description: "A button. A colleague can't read a practice somebody showed them anymore.",
        message: "Stop sharing",
      })}
    </Button>
  );
}
