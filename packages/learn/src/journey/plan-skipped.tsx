"use client";

import { type PlanPathFields } from "@zoonk/core/plans/plan-path-view-contract";
import { Button } from "@zoonk/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import {
  LIST_ROW_CLASS,
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowBody,
  ListRowChevronSpace,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "../_components/list-group";
import { PageSection } from "../_components/page";
import { ChangeSaveError } from "../_components/save-error";
import { usePlanScreen } from "../plan/plan-context";
import { useLessonCount } from "../plan/use-bases-texts";
import { usePathStageName } from "./path-stage-row";

type SkippedRow = PlanPathFields["skipped"]["rows"][number];

function AddBackButton({ itemKey }: { itemKey: string }) {
  const t = useExtracted();
  const { actions, keepFocus } = usePlanScreen();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const addBack = () =>
    startTransition(async () => {
      keepFocus();
      const added = await untilNavigation(actions.addBack(itemKey)).catch(() => false);

      if (added !== LEFT) {
        setFailed(!added);
      }
    });

  return (
    <span className="flex shrink-0 flex-col items-end gap-1 self-center">
      <Button busy={pending} onClick={addBack} size="sm" variant="outline">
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
 * The Plan's last row: what the learner skipped and what a test found they know, each with Add back,
 * which brings exactly that row back to its place on the path.
 */
export function PlanSkipped() {
  const t = useExtracted();
  const lessonCount = useLessonCount();
  const { plan } = usePlanScreen();
  const { lessons, rows } = plan.skipped;

  if (rows.length === 0) {
    return null;
  }

  return (
    <PageSection aria-label={t("Skipped")} data-slot="plan-skipped">
      <Collapsible>
        <CollapsibleTrigger className={cn(LIST_ROW_INTERACTIVE_CLASS, "border-t")}>
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle className="text-muted-foreground">
                {t({
                  description:
                    "[item-status] Names the fold at the end of a learner's plan that holds the lessons, chapters and subjects they skipped or already knew.",
                  message: "Skipped",
                })}
              </ListRowTitle>
            </ListRowContent>
            {lessons > 0 && <ListRowTrailing>{lessonCount(lessons)}</ListRowTrailing>}
          </ListRowBody>
          <FoldChevron />
        </CollapsibleTrigger>

        <CollapsibleContent className={ROW_FOLD_CLASS}>
          <ListGroup as="ul" className="border-t">
            {rows.map((row) => (
              <li key={row.key}>
                <SkippedItem row={row} />
              </li>
            ))}
          </ListGroup>
        </CollapsibleContent>
      </Collapsible>
    </PageSection>
  );
}
