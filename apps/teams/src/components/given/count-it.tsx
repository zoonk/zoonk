"use client";

import { countAloneAction } from "@/components/today/today-actions";
import { useChange } from "@/components/use-change";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { NowCard, NowTitle } from "./now-card";

/** They took it before anybody gave it, which the company was never told. It counts only if they say so. */
export function CountIt({
  company,
  givenId,
  title,
}: {
  company: string;
  givenId: string;
  title: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <NowCard
      action={
        <Button
          busy={pending}
          onClick={() => change(() => countAloneAction({ company, givenId }))}
          size="lg"
        >
          {t({
            description:
              "A button. Makes a course somebody took by themselves count as done for their company.",
            message: "Count it",
          })}
        </Button>
      }
    >
      <NowTitle>
        {t({
          description:
            "Offers to count a course somebody took by themselves. {title} is the course.",
          message: "You already took {title}",
          values: { title },
        })}
      </NowTitle>
      <p className="text-muted-foreground text-sm">
        {t({
          description: "Under an offer to count a course somebody took by themselves.",
          message: "Your company doesn’t know unless you count it.",
        })}
      </p>
    </NowCard>
  );
}
