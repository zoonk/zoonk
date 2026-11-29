"use client";

import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { safeAsync } from "@zoonk/utils/error";
import { CalendarMinusIcon, CalendarPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { createContext, use, useTransition } from "react";
import { TaskHeaderMenu } from "../_components/task-header";
import { type DayStep } from "./session-types";
import { useBlockTitle } from "./use-block-copy";

export type SkipStudyBlock = (beforeSkip?: () => Promise<boolean>) => Promise<void>;

export const StudyBlockSkipContext = createContext<SkipStudyBlock | null>(null);

export function useStudyBlockSkip() {
  return use(StudyBlockSkipContext);
}

export function StudyBlockSkipItem({
  onSelect,
  putBack = false,
}: {
  onSelect: () => Promise<void>;
  putBack?: boolean;
}) {
  const t = useExtracted();
  const [pending, startTransition] = useTransition();

  return (
    <DropdownMenuItem
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await safeAsync(onSelect);
        })
      }
    >
      {putBack ? <CalendarPlusIcon aria-hidden="true" /> : <CalendarMinusIcon aria-hidden="true" />}
      {putBack ? t("Put back today") : t("Skip this for today")}
    </DropdownMenuItem>
  );
}

export function TaskStudyBlockSkipMenu({
  beforeSkip,
  disabled = false,
  label,
}: {
  beforeSkip?: () => Promise<boolean>;
  disabled?: boolean;
  label?: string;
}) {
  const skip = useStudyBlockSkip();

  if (!skip || disabled) {
    return null;
  }

  return (
    <TaskHeaderMenu label={label}>
      <StudyBlockSkipItem onSelect={() => skip(beforeSkip)} />
    </TaskHeaderMenu>
  );
}

export function NamedStudyBlockSkipMenu({
  block,
  onSelect,
  row = false,
}: {
  block: DayStep;
  onSelect: ((block: DayStep) => Promise<void>) | undefined;
  row?: boolean;
}) {
  const t = useExtracted();
  const title = useBlockTitle();

  if (!block.skip || !onSelect) {
    return null;
  }

  return (
    <TaskHeaderMenu label={t("More options for {title}", { title: title(block) })} row={row}>
      <StudyBlockSkipItem onSelect={() => onSelect(block)} putBack={block.skip === "putBack"} />
    </TaskHeaderMenu>
  );
}
