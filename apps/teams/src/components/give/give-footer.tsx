"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { DrawerFooter } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { type Preview } from "./use-preview";

export function GiveFooter({
  canGive,
  isDayKnown,
  left,
  onBack,
  onGive,
  pending,
  people,
  preview,
  whoeverJoins,
}: {
  canGive: boolean;
  isDayKnown: boolean;
  /** Questions to the company that come before it's given. */
  left: number;
  onBack?: () => void;
  onGive: () => void;
  pending: boolean;
  people: number;
  /** Null while they're counted. */
  preview: Preview | null;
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

  const isDisabled = !canGive || (people === 0 && !whoeverJoins);

  // What nobody can press says why, in its own place.
  const havingLabel =
    isDisabled && canGive && preview
      ? t({
          description:
            "In a button nobody can press: everybody picked for a course was given it already.",
          message: "Already given",
        })
      : whoeverLabel;

  const givesLabel =
    people > 0
      ? t("{count, plural, one {Give it to # person} other {Give it to # people}}", {
          count: people,
        })
      : havingLabel;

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
      <EnterButton busy={pending} disabled={isDisabled || !isDayKnown} onClick={onGive} size="lg">
        {label}
      </EnterButton>
    </DrawerFooter>
  );
}
