"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { DrawerFooter } from "@zoonk/ui/components/drawer";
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

  const whoeverLabel = canGive
    ? t({
        description: "A button. Gives a course to whoever joins later.",
        message: "Give it to whoever joins",
      })
    : t({
        description: "A button. Opens who gets a course, a conversation to practice or a language.",
        message: "Give it to…",
      });

  const label =
    people > 0
      ? t("{count, plural, one {Give it to # person} other {Give it to # people}}", {
          count: people,
        })
      : whoeverLabel;

  return (
    <DrawerFooter>
      {onBack && (
        <Button onClick={onBack} size="lg" variant="outline">
          {t("Back")}
        </Button>
      )}
      <EnterButton
        busy={pending}
        className="flex-1"
        disabled={!canGive || (people === 0 && !whoeverJoins)}
        onClick={onGive}
        size="lg"
      >
        {label}
      </EnterButton>
    </DrawerFooter>
  );
}
