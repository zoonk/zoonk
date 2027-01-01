"use client";

import { useGive } from "@/components/give/give";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

/** The one filled button of a person's and a team's page, unless something there waits for whoever reads it. */
export function GiveCourse({
  isMain = true,
  ...given
}: Parameters<typeof useGive>[0] & { isMain?: boolean }) {
  const t = useExtracted();
  const { press } = useGive(given);

  return (
    <Button onClick={press} size="bar" variant={isMain ? "default" : "outline"}>
      {t({
        description:
          "A button. On the page of a person or a team at work: opens what they can be given to learn or do.",
        message: "Give a course",
      })}
    </Button>
  );
}
