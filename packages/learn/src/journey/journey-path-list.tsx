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
  ListRowChevronSpace,
  ListRowContent,
  ListRowTitle,
} from "../_components/list-group";
import { DoneMark, StatusMark } from "../_components/status-mark";
import { usePlanScreen } from "../plan/plan-context";
import { JourneyChapters } from "./journey-chapters";
import { type JourneyPathLinks } from "./journey-links";
import { PathListProvider } from "./path-list-context";
import {
  PathStageRowContent,
  STAGE_MARK_CLASS,
  STAGE_ROWS_CLASS,
  usePathStagesName,
  useStageState,
} from "./path-stage-row";
import {
  type PathStageRow,
  type PathStageView,
  foldFinishedStages,
  listPathStageRows,
} from "./path-stages";

/** What a fold opens: its rows under a hairline, the fold's own row above it. */
const FOLD_CONTENT_CLASS = "-mx-bleed px-bleed";

function StageItem({ stage }: { stage: PathStageView }) {
  const current = stage.state === "current";

  if (stage.chapters.length === 0) {
    return (
      <li data-state={stage.state}>
        <ListRow>
          <PathStageRowContent stage={stage} />
          <ListRowChevronSpace />
        </ListRow>
      </li>
    );
  }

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
            <JourneyChapters stage={stage} />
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
  spoken,
}: {
  children: React.ReactNode;
  label: string;
  mark: React.ReactNode;
  spoken?: string;
}) {
  return (
    <li>
      <Collapsible>
        <CollapsibleTrigger
          aria-label={spoken ? `${label}${spoken}` : undefined}
          className={LIST_ROW_INTERACTIVE_CLASS}
          data-slot="path-fold-row"
        >
          {/* Open, its stages carry their own checks, so the fold's would count one more; its label
              stays where it was. */}
          <span
            aria-hidden="true"
            className={`${STAGE_MARK_CLASS} [[data-panel-open]>&]:invisible`}
          >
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

function StageRowItem({ row }: { row: PathStageRow<PathStageView> }) {
  const t = useExtracted();
  const stagesName = usePathStagesName();
  const stageState = useStageState();

  if (row.kind === "stage") {
    return <StageItem stage={row.stage} />;
  }

  if (row.kind === "finished") {
    return (
      <FoldItem
        label={stagesName(row.stages)}
        mark={row.over === "known" ? <StatusMark status="skipped" /> : <DoneMark />}
        spoken={row.stages[0] && stageState(row.stages[0])}
      >
        {row.stages.map((stage) => (
          <StageItem key={stage.number} stage={stage} />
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
        <StageRowItem key={getRowKey(farRow)} row={farRow} />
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
            <ListRowTitle>{goal.displayName}</ListRowTitle>
          </ListRowContent>
        </ListRowBody>
      </ListRow>
    </li>
  );
}

/**
 * The path's stages as the Plan draws them: finished runs folded where they sit, the learner's stage
 * open on its chapters, the next two, then the rest behind their count. `children` end the list.
 */
export function PathStageList({
  children,
  stages,
}: {
  children?: React.ReactNode;
  stages: readonly PathStageView[];
}) {
  const t = useExtracted();

  return (
    <ListGroup aria-label={t("Your path")} as="ol" data-slot="journey-path-list">
      {listPathStageRows(stages).map((row) => (
        <StageRowItem key={getRowKey(row)} row={row} />
      ))}
      {children}
    </ListGroup>
  );
}

/** The plan as one run of numbered stages, ending at the goal's flag. */
export function JourneyPathList({ links }: { links: JourneyPathLinks }) {
  const { plan } = usePlanScreen();

  return (
    <PathListProvider value={{ links }}>
      <PathStageList stages={plan.stages}>
        <FinishItem />
      </PathStageList>
    </PathListProvider>
  );
}
