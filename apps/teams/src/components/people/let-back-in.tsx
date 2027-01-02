"use client";

import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useBringBack } from "./use-bring-back";

export function LetBackIn({
  company,
  person,
  size,
}: {
  company: string;
  person: { id: string; name: string };
  /** `sm` in a list, where its name says who it's about. */
  size: "bar" | "sm";
}) {
  const t = useExtracted();
  const { bringBack, pending } = useBringBack(company);

  return (
    <Button busy={pending} onClick={() => bringBack(person)} size={size} variant="outline">
      {t({
        description: "A button. Puts somebody who left a company back in it.",
        message: "Let back in",
      })}
      {size === "sm" && <span className="sr-only"> {person.name}</span>}
    </Button>
  );
}
