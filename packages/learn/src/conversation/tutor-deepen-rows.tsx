import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { CircleDashedIcon, CircleMinusIcon, CirclePlusIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useIsoToday } from "../_utils/iso-date";
import { NearPlanDate } from "../plan/plan-date-text";

type Deepen = NonNullable<PlanChangeView["deepen"]>;
type Incoming = Deepen["incoming"][number];

const MARK_CLASS = "mt-0.5 size-4 shrink-0";
const FACT_CLASS = "text-muted-foreground text-xs";

const INCOMING_MARKS = { new: CircleDashedIcon, ready: CirclePlusIcon, redo: RotateCcwIcon };

function IncomingRow({
  count,
  redoHere,
  row,
}: {
  count: number;
  redoHere: boolean;
  row: Incoming;
}) {
  const t = useExtracted();
  const today = useIsoToday();
  const Mark = INCOMING_MARKS[row.kind];

  const markLabel = { new: t("Lesson to be written"), ready: t("Lesson added"), redo: t("Redo") }[
    row.kind
  ];

  const title =
    row.kind === "new"
      ? t("{count, plural, one {# new lesson} other {# new lessons}}", { count })
      : (row.kind === "redo" && redoHere && t("Redo this lesson")) || row.title;

  return (
    <li className="flex gap-3 py-2">
      <Mark aria-label={markLabel} className={MARK_CLASS} role="img" />
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className={cn("min-w-0 wrap-break-word", row.kind === "redo" && "font-medium")}>
          {title}
        </span>
        <span className={FACT_CLASS}>
          {row.kind === "new" && (
            <>
              {t("being prepared")}
              {" · "}
            </>
          )}
          <NearPlanDate inWords={row.kind === "new"} isoDate={row.day} today={today} />
        </span>
      </div>
    </li>
  );
}

function DonorRow({ donor }: { donor: Deepen["donors"][number] }) {
  const t = useExtracted();
  const { area, evidence, lessons } = donor;

  return (
    <li className="flex gap-3 py-2">
      <CircleMinusIcon
        aria-label={t("Lessons removed")}
        className={cn(MARK_CLASS, "text-muted-foreground")}
        role="img"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <span className="min-w-0 wrap-break-word">
            {t("{lessons, plural, one {# lesson from {area}} other {# lessons from {area}}}", {
              area,
              lessons,
            })}
          </span>
          <span className={cn(FACT_CLASS, evidence.kind === "strength" && "font-mono")}>
            {evidence.kind === "priority"
              ? t("lower priority")
              : t("{correct, number}/{total, number} correct", evidence)}
          </span>
        </div>
        {evidence.kind === "strength" && (
          <Meter>
            <MeterFill
              className="bg-muted-foreground/55"
              share={evidence.correct / evidence.total}
            />
          </Meter>
        )}
      </div>
    </li>
  );
}

function titledRows(incoming: Deepen["incoming"]) {
  const occurrences = new Map<string, number>();

  return incoming
    .filter((row) => row.kind !== "new")
    .map((row) => {
      const identity = JSON.stringify([row.kind, row.day, row.title]);
      const occurrence = (occurrences.get(identity) ?? 0) + 1;
      occurrences.set(identity, occurrence);
      return { key: `${identity}:${occurrence}`, row };
    });
}

export function TutorDeepenRows({ deepen, sameLesson }: { deepen: Deepen; sameLesson: boolean }) {
  const written = Map.groupBy(
    deepen.incoming.filter((row) => row.kind === "new"),
    (row) => row.day,
  );

  return (
    <div className="text-sm">
      <ul className="divide-y">
        {titledRows(deepen.incoming).map(({ key, row }) => (
          <IncomingRow
            count={1}
            key={key}
            redoHere={sameLesson || row.title === deepen.topic}
            row={row}
          />
        ))}
        {[...written]
          .toSorted(([first], [second]) => first.localeCompare(second))
          .map(([date, rows]) => (
            <IncomingRow
              count={rows.length}
              key={date}
              redoHere={false}
              row={{ day: date, kind: "new", title: null }}
            />
          ))}
      </ul>
      {deepen.donors.length > 0 && (
        <ul className="mt-2 divide-y border-t pt-1">
          {deepen.donors.map((donor) => (
            <DonorRow donor={donor} key={donor.area} />
          ))}
        </ul>
      )}
    </div>
  );
}
