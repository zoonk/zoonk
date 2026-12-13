"use client";

import { type ChapterLessonChange } from "@zoonk/core/plans/chapter-lessons-contract";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { ListPlusIcon, Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { ListRow, ListRowContent, ListRowDescription, ListRowTitle } from "./list-group";
import { useChangeSaveFailed } from "./save-error";

function Placement({ change, unit }: { change: ChapterLessonChange; unit: boolean }) {
  const t = useExtracted();

  if (change.kind === "undo") {
    return t("Added to your plan");
  }

  if (change.placement === "plan") {
    return t("At the end of your plan");
  }

  return unit ? t("At the end of this unit") : t("At the end of this chapter");
}

export function LessonPlanAction({
  change,
  onChange,
  unit = false,
}: {
  change: ChapterLessonChange;
  onChange: (quote: string) => Promise<boolean>;
  unit?: boolean;
}) {
  const t = useExtracted();
  const [pending, startTransition] = useTransition();
  const failed = useChangeSaveFailed();
  const undo = change.kind === "undo";

  function save() {
    startTransition(async () => {
      const { data } = await safeAsync(() => onChange(change.quote));

      if (!data) {
        failed();
      }
    });
  }

  return (
    <ListRow className="flex-wrap items-center">
      <ListRowContent aria-live="polite" className="basis-36">
        <ListRowTitle>
          {t("{count, plural, one {+# lesson} other {+# lessons}}", { count: change.count })}
        </ListRowTitle>
        <ListRowDescription>
          <Placement change={change} unit={unit} />
        </ListRowDescription>
      </ListRowContent>
      <Button
        busy={pending}
        icon={undo ? <Undo2Icon /> : <ListPlusIcon />}
        onClick={save}
        variant="outline"
        type="button"
      >
        {undo ? t("Undo") : t("Add to plan")}
      </Button>
    </ListRow>
  );
}
