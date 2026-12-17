"use client";

import { type PathLinkOutline } from "@zoonk/core/plans/plan-link-contract";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { useExtracted } from "next-intl";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "../_components/list-group";
import { StatusMark } from "../_components/status-mark";
import { PathStageRowContent, STAGE_MARK_CLASS, STAGE_ROWS_CLASS } from "../journey/path-stage-row";
import { type PathStageRow, listPathStageRows } from "../journey/path-stages";
import { useLessonCount } from "./use-bases-texts";

type SharedStage = PathLinkOutline["stages"][number] & { number: number; state: "upcoming" };

function SharedTopicRow({
  showLessonCounts,
  topic,
}: {
  showLessonCounts: boolean;
  topic: SharedStage["topics"][number];
}) {
  const lessonCount = useLessonCount();

  return (
    <li>
      <ListRow>
        <ListRowLeading>
          <StatusMark status="todo" />
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle className="wrap-anywhere">{topic.name}</ListRowTitle>
          </ListRowContent>
          {showLessonCounts && <ListRowTrailing>{lessonCount(topic.lessons)}</ListRowTrailing>}
        </ListRowBody>
      </ListRow>
    </li>
  );
}

function SharedStageItem({
  open,
  showLessonCounts,
  stage,
}: {
  open: boolean;
  showLessonCounts: boolean;
  stage: SharedStage;
}) {
  return (
    <li>
      <Collapsible defaultOpen={open}>
        <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS}>
          <PathStageRowContent
            stage={{
              lessonsDone: 0,
              lessonsTotal: showLessonCounts ? stage.lessons : undefined,
              number: stage.number,
              state: "upcoming",
            }}
          />
          <FoldChevron />
        </CollapsibleTrigger>

        <CollapsibleContent className={ROW_FOLD_CLASS}>
          <ListGroup as="ol" className={`border-t ${STAGE_ROWS_CLASS}`}>
            {stage.topics.map((topic, index) => (
              <SharedTopicRow
                // oxlint-disable-next-line react/no-array-index-key -- A shared plan's topics are fixed; their order is their identity.
                key={index}
                showLessonCounts={showLessonCounts}
                topic={topic}
              />
            ))}
          </ListGroup>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function SharedRow({
  row,
  showLessonCounts,
}: {
  row: PathStageRow<SharedStage>;
  showLessonCounts: boolean;
}) {
  const t = useExtracted();

  if (row.kind === "stage") {
    return (
      <SharedStageItem
        open={row.stage.number === 1}
        showLessonCounts={showLessonCounts}
        stage={row.stage}
      />
    );
  }

  return (
    <li>
      <Collapsible>
        <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS}>
          <span aria-hidden="true" className={STAGE_MARK_CLASS} />
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle className="text-muted-foreground">
                {t("{count, plural, one {# more stage} other {# more stages}}", {
                  count: row.stages.length,
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowBody>
          <FoldChevron />
        </CollapsibleTrigger>

        <CollapsibleContent className={ROW_FOLD_CLASS}>
          <ListGroup as="ol" className="border-t">
            {row.stages.map((stage) => (
              <SharedStageItem
                key={stage.number}
                open={false}
                showLessonCounts={showLessonCounts}
                stage={stage}
              />
            ))}
          </ListGroup>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/**
 * A shared plan as the numbered stages a new plan starts with, the first open on its topics, as the
 * Plan shows them every day. Nobody has walked it yet.
 */
export function SharedPlanPath({
  showLessonCounts,
  stages,
}: {
  showLessonCounts: boolean;
  stages: PathLinkOutline["stages"];
}) {
  const t = useExtracted();

  const numbered = stages.map((stage, index): SharedStage => ({
    ...stage,
    number: index + 1,
    state: "upcoming",
  }));

  return (
    <ListGroup aria-label={t("Your path")} as="ol" data-slot="shared-plan-path">
      {listPathStageRows(numbered).map((row) => (
        <SharedRow
          key={row.kind === "stage" ? row.stage.number : `far:${row.stages[0]?.number}`}
          row={row}
          showLessonCounts={showLessonCounts}
        />
      ))}
    </ListGroup>
  );
}
