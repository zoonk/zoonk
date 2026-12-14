import { cn } from "@zoonk/ui/lib/utils";
import { Check } from "lucide-react";
import { useExtracted } from "next-intl";
import { ANSWER_LINE } from "./answer-tone";
import { SortedRow } from "./sortable-list";
import { type StepResult, stepResults } from "./step-results";

function StepMark({ result, revealed }: { result: StepResult; revealed: boolean }) {
  const t = useExtracted();
  const { position, learnerPosition: had } = result;

  if (!revealed || had === null) {
    return (
      <span className={revealed ? "text-success-text" : "text-muted-foreground"}>{position}</span>
    );
  }

  if (had === position) {
    return (
      <>
        <Check
          aria-hidden="true"
          className="text-success-text in-data-arrives:animate-draw size-4 [--draw-from:-24]"
        />
        <span className="sr-only">
          {t("Step {position}, where you had it:", { position: String(position) })}
        </span>
      </>
    );
  }

  return (
    <>
      <span
        aria-hidden="true"
        className="flex flex-col items-center text-sm leading-none tabular-nums"
      >
        <span className="text-muted-foreground decoration-destructive-text text-xs leading-none line-through decoration-1">
          {had}
        </span>
        <span className="text-success-text font-semibold">{position}</span>
      </span>
      <span className="sr-only">
        {t(
          "Step {position}, you had it {had, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}:",
          { had, position: String(position) },
        )}
      </span>
    </>
  );
}

function stepTone({ learnerPosition, position }: StepResult) {
  return learnerPosition === position ? cn(ANSWER_LINE.right, "bg-success/10") : ANSWER_LINE.missed;
}

export function CheckedOrder({
  children,
  expected,
  order,
}: {
  children: (id: string) => React.ReactNode;
  expected: readonly string[];
  order: readonly string[];
}) {
  const t = useExtracted();
  const revealed = expected.length > 0;
  const results = stepResults({ expected: revealed ? expected : order, order });

  return (
    <ol
      aria-label={revealed ? t("The right order") : t("Steps, in your order")}
      className="flex flex-col gap-2"
    >
      {results.map((result) => (
        <SortedRow
          className={revealed ? stepTone(result) : undefined}
          data-slides={result.id}
          key={result.id}
          lead={<StepMark result={result} revealed={revealed} />}
        >
          {children(result.id)}
        </SortedRow>
      ))}
    </ol>
  );
}
