"use client";

import { useExtracted, useFormatter } from "next-intl";
import { TaskClose } from "../../_components/task-close";
import {
  TaskHeader,
  TaskHeaderBar,
  TaskHeaderSegments,
  TaskHeaderSide,
  TaskHeaderTitle,
  type TaskSegment,
} from "../../_components/task-header";
import { TaskHeaderMiddle } from "../../_components/task-layout";

const PERCENT = 100;

export function QuestionBlockClose({ href }: { href: string }) {
  const t = useExtracted();
  return <TaskClose href={href} label={t("Leave. Your answers are saved.")} />;
}

export function QuestionBlockHeader({
  close,
  index,
  menu,
  segments,
  title,
  total,
}: {
  close: React.ReactNode;
  index: number;
  menu?: React.ReactNode;
  segments: readonly TaskSegment[];
  title: string;
  total: number;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const current = Math.min(index + 1, total);

  return (
    <TaskHeader className="bg-background sticky top-0">
      <TaskHeaderBar>
        <TaskHeaderSide align="start">{close}</TaskHeaderSide>
        <TaskHeaderMiddle>
          <TaskHeaderTitle title={title} />
        </TaskHeaderMiddle>
        <TaskHeaderSide align="end">{menu}</TaskHeaderSide>
      </TaskHeaderBar>

      {total > 0 && (
        <TaskHeaderSegments
          count={
            <span
              aria-hidden="true"
              className="text-muted-foreground shrink-0 text-sm tabular-nums"
            >
              {`${format.number(current)} / ${format.number(total)}`}
            </span>
          }
          label={t("Question {current, number} of {total, number}", { current, total })}
          segments={segments}
          value={(index / total) * PERCENT}
        />
      )}
    </TaskHeader>
  );
}
