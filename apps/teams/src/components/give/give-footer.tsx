"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { DrawerFooter } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";

export function GiveFooter({
  canGive,
  left,
  onBack,
  onGive,
  pending,
  people,
  whoeverJoins,
}: {
  canGive: boolean;
  /** Questions to the company that come before it's given. */
  left: number;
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

  const givesLabel =
    people > 0
      ? t("{count, plural, one {Give it to # person} other {Give it to # people}}", {
          count: people,
        })
      : whoeverLabel;

  const label =
    left > 0
      ? t({
          description:
            "A button. After picking who gets a course: goes on to a few questions about the company, and then it's given.",
          message: "{count, plural, one {Next, # question} other {Next, # questions}}",
          values: { count: left },
        })
      : givesLabel;

  return (
    <DrawerFooter>
      {onBack && (
        <Button onClick={onBack} size="lg" variant="outline">
          {t("Back")}
        </Button>
      )}
      <EnterButton
        busy={pending}
        disabled={!canGive || (people === 0 && !whoeverJoins)}
        onClick={onGive}
        size="lg"
      >
        {label}
      </EnterButton>
    </DrawerFooter>
  );
}
