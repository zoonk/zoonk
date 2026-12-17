import { type PathOperation } from "@zoonk/core/plans/path-plan-contract";
import { useExtracted } from "next-intl";
import { KindMark } from "../_components/kind-tile";
import { useFormatIsoDate } from "../_utils/iso-date";

/** The mock exams a change dates, a row each: its mark, its date and the exam's day it sits. */
export function TutorMockRows({ operations }: { operations: readonly PathOperation[] }) {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  const turns = operations.flatMap((operation) =>
    operation.kind === "addMockTurns" ? operation.turns : [],
  );

  if (turns.length === 0) {
    return null;
  }

  return (
    <ul className="divide-y text-sm">
      {turns.map(({ day, from }) => (
        <li className="flex items-center gap-3 py-2" key={`${from}:${day}`}>
          <KindMark kind="mock" />
          <span className="sr-only">{t("Mock exam")}</span>
          <span className="min-w-0 flex-1 font-medium">
            {formatDate(from, "row", { weekday: true })}
          </span>
          {day !== null && (
            <span className="text-muted-foreground text-xs">
              {t("Day {number, number}", { number: day })}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
