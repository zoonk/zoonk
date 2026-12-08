import { KindMark, type LearnKind } from "@zoonk/learn/_components/kind-tile";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { DayMeter, type DaySegmentState } from "@zoonk/learn/today/day-segments";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";

export type DayListStep = {
  detail?: string;
  id: string;
  kind: LearnKind;
  minutes: number;
  state: "ahead" | "current" | "done";
  title: string;
};

const SEGMENT_STATE: Record<DayListStep["state"], DaySegmentState> = {
  ahead: "ahead",
  current: "current",
  done: "done",
};

function DayRow({ minutesText, step }: { minutesText: string; step: DayListStep }) {
  const done = step.state === "done";

  return (
    <ListRow data-highlighted={step.state === "current" || undefined} role="listitem">
      <ListRowLeading>
        {done ? <DoneMark className="size-3.5" /> : <KindMark kind={step.kind} />}
      </ListRowLeading>

      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className={cn(done && "text-muted-foreground")}>{step.title}</ListRowTitle>
          {!done && step.detail && <ListRowDescription>{step.detail}</ListRowDescription>}
        </ListRowContent>

        {!done && <ListRowTrailing>{minutesText}</ListRowTrailing>}
      </ListRowBody>
    </ListRow>
  );
}

export function DayList({
  className,
  minutesText,
  steps,
}: {
  className?: string;
  minutesText: (minutes: number) => string;
  steps: readonly DayListStep[];
}) {
  return (
    <ListGroup className={cn("isolate", className)} role="list">
      {steps.map((step) => (
        <DayRow key={step.id} minutesText={minutesText(step.minutes)} step={step} />
      ))}
    </ListGroup>
  );
}

export async function DaySegments({
  className,
  steps,
}: {
  className?: string;
  steps: readonly DayListStep[];
}) {
  const t = await getExtracted();
  const done = steps.filter((step) => step.state === "done").length;

  return (
    <DayMeter
      className={className}
      label={t({
        description:
          "[session-progress] Number of completed steps out of the total for today’s study session.",
        message:
          "{done, plural, =0 {# of {total, number} done} one {# of {total, number} done} other {# of {total, number} done}}",
        values: { done, total: steps.length },
      })}
      parts={steps.map((step) => ({ id: step.id, state: SEGMENT_STATE[step.state] }))}
    />
  );
}
