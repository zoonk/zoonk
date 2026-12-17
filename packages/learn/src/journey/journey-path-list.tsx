"use client";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowTitle,
} from "../_components/list-group";
import { DoneMark } from "../_components/status-mark";
import { usePlanScreen } from "../plan/plan-context";
import { JourneyChapters } from "./journey-chapters";
import { type JourneyPathLinks } from "./journey-links";
import {
  PathStageRowContent,
  STAGE_MARK_CLASS,
  STAGE_ROWS_CLASS,
  usePathStagesName,
} from "./path-stage-row";
import {
  type PathStageRow,
  type PathStageView,
  foldFinishedStages,
  listPathStageRows,
} from "./path-stages";

/** What a fold opens: its rows under a hairline, the fold's own row above it. */
const FOLD_CONTENT_CLASS = "-mx-bleed px-bleed";

function StageItem({ links, stage }: { links: JourneyPathLinks; stage: PathStageView }) {
  const current = stage.state === "current";

  return (
    <li data-state={stage.state}>
      {/* The key remounts the stage when the plan goes on elsewhere, so one opened or shut by
          hand keeps it until then. */}
      <Collapsible defaultOpen={current} key={current ? "open" : "shut"}>
        <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS} data-slot="path-stage-row">
          <PathStageRowContent stage={stage} />
          <FoldChevron />
        </CollapsibleTrigger>

        <CollapsibleContent className={FOLD_CONTENT_CLASS}>
          <div className={`border-t ${STAGE_ROWS_CLASS}`}>
            <JourneyChapters links={links} stage={stage} />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function FoldItem({
  children,
  label,
  mark,
}: {
  children: React.ReactNode;
  label: string;
  mark: React.ReactNode;
}) {
  return (
    <li>
      <Collapsible>
        <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS} data-slot="path-fold-row">
          <span aria-hidden="true" className={STAGE_MARK_CLASS}>
            {mark}
          </span>
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle className="text-muted-foreground">{label}</ListRowTitle>
            </ListRowContent>
          </ListRowBody>
          <FoldChevron />
        </CollapsibleTrigger>

        <CollapsibleContent className={FOLD_CONTENT_CLASS}>
          <ListGroup as="ol" className="border-t">
            {children}
          </ListGroup>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function getRowKey(row: PathStageRow<PathStageView>): string {
  return row.kind === "stage" ? String(row.stage.number) : `${row.kind}:${row.stages[0]?.number}`;
}

function StageRowItem({
  links,
  row,
}: {
  links: JourneyPathLinks;
  row: PathStageRow<PathStageView>;
}) {
  const t = useExtracted();
  const stagesName = usePathStagesName();

  if (row.kind === "stage") {
    return <StageItem links={links} stage={row.stage} />;
  }

  if (row.kind === "finished") {
    return (
      <FoldItem label={stagesName(row.stages)} mark={<DoneMark />}>
        {row.stages.map((stage) => (
          <StageItem key={stage.number} links={links} stage={stage} />
        ))}
      </FoldItem>
    );
  }

  return (
    <FoldItem
      label={t("{count, plural, one {# more stage} other {# more stages}}", {
        count: row.stages.length,
      })}
      mark={null}
    >
      {foldFinishedStages(row.stages).map((farRow) => (
        <StageRowItem key={getRowKey(farRow)} links={links} row={farRow} />
      ))}
    </FoldItem>
  );
}

function FinishItem() {
  const { goal } = usePlanScreen();

  return (
    <li data-state="finish">
      <ListRow>
        <span aria-hidden="true" className={STAGE_MARK_CLASS}>
          <FlagIcon className="size-4" />
        </span>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle className="font-semibold">{goal.displayName}</ListRowTitle>
          </ListRowContent>
        </ListRowBody>
      </ListRow>
    </li>
  );
}

/** The plan as one run of numbered stages, ending at the goal's flag. */
export function JourneyPathList({ links }: { links: JourneyPathLinks }) {
  const t = useExtracted();
  const { plan } = usePlanScreen();

  return (
    <ListGroup aria-label={t("Your path")} as="ol" data-slot="journey-path-list">
      {listPathStageRows(plan.stages).map((row) => (
        <StageRowItem key={getRowKey(row)} links={links} row={row} />
      ))}
      <FinishItem />
    </ListGroup>
  );
}
