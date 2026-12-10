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
import { cn } from "@zoonk/ui/lib/utils";

export type StepListItem = {
  detail?: string;
  id: string;
  kind: LearnKind;
  minutes: number;
  state: "ahead" | "current" | "done";
  title: string;
};

function StepRow({ minutesText, step }: { minutesText: string; step: StepListItem }) {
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

export function StepList({
  className,
  minutesText,
  steps,
}: {
  className?: string;
  minutesText: (minutes: number) => string;
  steps: readonly StepListItem[];
}) {
  return (
    <ListGroup className={cn("isolate", className)} role="list">
      {steps.map((step) => (
        <StepRow key={step.id} minutesText={minutesText(step.minutes)} step={step} />
      ))}
    </ListGroup>
  );
}
