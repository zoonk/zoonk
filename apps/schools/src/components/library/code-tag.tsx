"use client";

import { type LibraryItem } from "@zoonk/core/schools/library/library-contract";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PlanSheet } from "../plan/plan-sheet";
import { ItemCode } from "./item-code";
import { OfficialCredit, OfficialText } from "./official-text";

/** A topic's official code, or its framework's name where it has none. It opens what the curriculum says. */
export function CodeTag({
  item,
  startsRow = false,
}: {
  item: LibraryItem;
  /** Nothing is before it on its row, so its words start where the title's do. */
  startsRow?: boolean;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const name = item.code ?? item.framework;

  return (
    <>
      <Button
        aria-label={t({
          description:
            "[button] Opens the official text of a curriculum's topic. {code} is its code.",
          message: "{code}, what the curriculum says",
          values: { code: name },
        })}
        className={cn(
          "text-muted-foreground h-9 max-w-44 px-2 font-normal @max-[32rem]/cover:-me-2",
          startsRow && "-ms-2",
        )}
        onClick={() => setIsOpen(true)}
        variant="ghost"
      >
        {item.code ? <ItemCode>{item.code}</ItemCode> : <span className="text-xs">{name}</span>}
      </Button>
      {isOpen && (
        <PlanSheet onClose={() => setIsOpen(false)} title={name}>
          <OfficialText item={{ ...item, code: null }} />
          <OfficialCredit item={item} />
        </PlanSheet>
      )}
    </>
  );
}
