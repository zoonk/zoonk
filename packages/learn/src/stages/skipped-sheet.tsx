"use client";

import { type PlanPathFields } from "@zoonk/core/plans/plan-path-view-contract";
import { Button } from "@zoonk/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import {
  LIST_ROW_CLASS,
  ListGroup,
  ListRowBody,
  ListRowChevronSpace,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "../_components/list-group";
import { ChangeSaveError } from "../_components/save-error";
import { SheetHeader } from "../_components/sheet-header";
import { useSave } from "../_components/use-save";
import { usePlanScreen } from "../plan/plan-context";
import { useLessonCount } from "../plan/use-bases-texts";
import { usePathStageName } from "./stage-name";

export function useSkippedTitle(): string {
  const t = useExtracted();

  return t({
    description:
      "[skipped-lessons] Opens the lessons a learner's plan leaves out, each with a button that adds it back.",
    id: "planSkippedLessons",
    message: "Skipped lessons",
  });
}

type SkippedRow = PlanPathFields["skipped"]["rows"][number];

function AddBackButton({ itemKey }: { itemKey: string }) {
  const t = useExtracted();
  const { actions, keepFocus } = usePlanScreen();
  const { failed, isPending, save } = useSave();

  const addBack = () => {
    keepFocus();
    save(() => actions.addBack(itemKey));
  };

  return (
    <span className="flex shrink-0 flex-col items-end gap-1 self-center">
      <Button busy={isPending} onClick={addBack} size="sm" variant="outline">
        {t("Add back")}
      </Button>
      {failed && <ChangeSaveError className="text-end" />}
    </span>
  );
}

/** A row the learner can bring back, its Add back outside whatever its title opens. */
function SkippedLine({ children, itemKey }: { children: React.ReactNode; itemKey: string }) {
  return (
    <div className={cn(LIST_ROW_CLASS, "items-center")} data-slot="skipped-row">
      {children}
      <AddBackButton itemKey={itemKey} />
    </div>
  );
}

const GROUP_TRIGGER_CLASS =
  "focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-[3px]";

function SkippedTitle({ children }: { children: React.ReactNode }) {
  return (
    <ListRowContent>
      <ListRowTitle className="text-muted-foreground wrap-anywhere">{children}</ListRowTitle>
    </ListRowContent>
  );
}

function SkippedLesson({ item }: { item: SkippedRow["items"][number] }) {
  return (
    <li>
      <SkippedLine itemKey={item.key}>
        <SkippedTitle>{item.title}</SkippedTitle>
      </SkippedLine>
    </li>
  );
}

function SkippedGroup({ row, title }: { row: SkippedRow; title: string }) {
  const lessonCount = useLessonCount();

  return (
    <Collapsible>
      <SkippedLine itemKey={row.key}>
        <CollapsibleTrigger className={GROUP_TRIGGER_CLASS}>
          <ListRowBody>
            <SkippedTitle>{title}</SkippedTitle>
            <ListRowTrailing>{lessonCount(row.lessons)}</ListRowTrailing>
          </ListRowBody>
          <FoldChevron />
        </CollapsibleTrigger>
      </SkippedLine>

      <CollapsibleContent className={ROW_FOLD_CLASS}>
        <ListGroup as="ul" className="nested-rows border-t">
          {row.items.map((item) => (
            <SkippedLesson item={item} key={item.key} />
          ))}
        </ListGroup>
      </CollapsibleContent>
    </Collapsible>
  );
}

function SkippedItem({ row }: { row: SkippedRow }) {
  const lessonCount = useLessonCount();
  const stageName = usePathStageName();
  const title = row.title ?? stageName(row.number ?? 0);

  if (row.items.length > 0) {
    return <SkippedGroup row={row} title={title} />;
  }

  return (
    <SkippedLine itemKey={row.key}>
      <ListRowBody>
        <SkippedTitle>{title}</SkippedTitle>
        {row.lessons > 1 && <ListRowTrailing>{lessonCount(row.lessons)}</ListRowTrailing>}
      </ListRowBody>
      <ListRowChevronSpace />
    </SkippedLine>
  );
}

/**
 * What the learner skipped and what a test found they know, each with Add back, which brings exactly
 * that row back to its place on the path.
 */
export function SkippedSheet({
  onOpenChange,
  open,
}: {
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const { rows } = usePlanScreen().plan.skipped;
  const title = useSkippedTitle();

  return (
    <Drawer onOpenChange={onOpenChange} open={open && rows.length > 0}>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <SkippedList rows={rows} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

export function SkippedList({ rows }: { rows: readonly SkippedRow[] }) {
  return (
    <ListGroup as="ul" data-slot="plan-skipped">
      {rows.map((row) => (
        <li key={row.key}>
          <SkippedItem row={row} />
        </li>
      ))}
    </ListGroup>
  );
}
