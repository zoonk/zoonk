"use client";

import { useChange } from "@/lib/use-change";
import { startYearAction } from "@/lib/year-actions";
import { Button } from "@zoonk/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { CalendarDaysIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** A school with no year yet. Its place says when one starts, so there's nothing to fill in. */
export function NoYear({ schoolId }: { schoolId: string }) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CalendarDaysIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{t("Your school year isn’t set up yet")}</h2>
        </EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        <Button busy={pending} onClick={() => change(() => startYearAction(schoolId))}>
          {t("Set it up")}
        </Button>
      </EmptyContent>
    </Empty>
  );
}
