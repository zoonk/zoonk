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
    <Button
      aria-label={
        size === "sm"
          ? t({
              description:
                "Names the button “Let back in”. {name} is somebody who left the company.",
              message: "Let back in: {name}",
              values: { name: person.name },
            })
          : undefined
      }
      busy={pending}
      onClick={() => bringBack(person)}
      size={size}
      variant="outline"
    >
      {t({
        description: "A button. Puts somebody who left a company back in it.",
        message: "Let back in",
      })}
    </Button>
  );
}
