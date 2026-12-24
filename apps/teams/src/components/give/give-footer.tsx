"use client";

import { Button } from "@zoonk/ui/components/button";
import { DrawerFooter } from "@zoonk/ui/components/drawer";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { ChevronLeftIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** How many get it, on the button that gives it. */
export function GiveFooter({
  canGive,
  onBack,
  onGive,
  pending,
  people,
  whoeverJoins,
}: {
  canGive: boolean;
  onBack?: () => void;
  onGive: () => void;
  pending: boolean;
  people: number;
  whoeverJoins: boolean;
}) {
  const t = useExtracted();

  return (
    <DrawerFooter>
      {onBack && (
        <Button aria-label={t("Back")} onClick={onBack} size="icon-lg" variant="outline">
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
      )}
      <EnterButton
        busy={pending}
        className="flex-1"
        disabled={!canGive || (people === 0 && !whoeverJoins)}
        onClick={onGive}
        size="lg"
      >
        {people > 0
          ? t("{count, plural, one {Give it to # person} other {Give it to # people}}", {
              count: people,
            })
          : t({
              description: "[button] Gives a course to whoever joins later.",
              message: "Give it",
            })}
      </EnterButton>
    </DrawerFooter>
  );
}
