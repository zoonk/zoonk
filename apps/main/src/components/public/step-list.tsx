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

export type StepListItem = {
  detail?: string;
  id: string;
  kind: LearnKind;
  minutes?: number;
  state: "ahead" | "current" | "done";
  title: string;
};

const SEGMENT_STATE: Record<StepListItem["state"], DaySegmentState> = {
  ahead: "ahead",
  current: "current",
  done: "done",
};

function StepRow({ minutesText, step }: { minutesText: string | null; step: StepListItem }) {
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

        {!done && minutesText && <ListRowTrailing>{minutesText}</ListRowTrailing>}
      </ListRowBody>
    </ListRow>
  );
}

export function StepList({
  className,
  minutesText,
  steps,
}: {
  className?: string;
  minutesText?: (minutes: number) => string;
  steps: readonly StepListItem[];
}) {
  return (
    <ListGroup className={cn("isolate", className)} role="list">
      {steps.map((step) => (
        <StepRow
          key={step.id}
          minutesText={minutesText && step.minutes ? minutesText(step.minutes) : null}
          step={step}
        />
      ))}
    </ListGroup>
  );
}

export async function StepMeter({
  className,
  steps,
}: {
  className?: string;
  steps: readonly StepListItem[];
}) {
  const t = await getExtracted();
  const done = steps.filter((step) => step.state === "done").length;

  return (
    <DayMeter
      className={className}
      label={t({
        description:
          "[session-progress] Number of completed steps out of the total in a short group of lessons.",
        message:
          "{done, plural, =0 {# of {total, number} done} one {# of {total, number} done} other {# of {total, number} done}}",
        values: { done, total: steps.length },
      })}
      parts={steps.map((step) => ({ id: step.id, state: SEGMENT_STATE[step.state] }))}
    />
  );
}
