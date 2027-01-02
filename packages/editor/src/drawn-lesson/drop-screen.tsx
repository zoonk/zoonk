"use client";

import { Button } from "@zoonk/ui/components/button";
import { Trash2Icon, Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Takes a screen out of a lesson, or puts it back. */
export function DropScreen({
  disabled,
  isDropped,
  isNeeded,
  isPractice,
  onToggle,
}: {
  disabled: boolean;
  isDropped: boolean;
  /** So much went already that this one has to stay. */
  isNeeded: boolean;
  isPractice: boolean;
  onToggle: () => void;
}) {
  const t = useExtracted();

  if (isNeeded) {
    return (
      <p className="text-muted-foreground text-sm">
        {isPractice
          ? t({
              description:
                "In place of “Take it out”, once somebody took every other practice out of a lesson.",
              message: "The last practice stays.",
            })
          : t({
              description:
                "In place of “Take it out”, once somebody took so many screens out that the lesson can't go without this one.",
              message: "The lesson needs this one.",
            })}
      </p>
    );
  }

  return (
    <Button disabled={disabled} onClick={onToggle} size="sm" variant="outline">
      {isDropped ? <Undo2Icon aria-hidden="true" /> : <Trash2Icon aria-hidden="true" />}
      {isDropped
        ? t({
            description: "Brings back a screen somebody took out of a lesson.",
            message: "Put it back",
          })
        : t({
            description: "[screen] Takes a screen out of a lesson.",
            id: "takeScreenOut",
            message: "Take it out",
          })}
    </Button>
  );
}
