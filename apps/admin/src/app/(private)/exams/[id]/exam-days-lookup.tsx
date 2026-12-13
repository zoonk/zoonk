import { AdminSection, AdminSectionSkeleton } from "@/components/admin-section";
import { DetailField, DetailFields } from "@/components/detail-field";
import { StateMark } from "@/components/state-mark";
import { getExamDaysLookup } from "@/data/exams/get-exam-days-lookup";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDateTime, formatDay } from "@/lib/format";
import { type ExamDaysLookupView } from "@zoonk/core/library/exams/exam-days-lookup-view";
import { Suspense } from "react";

const SKIP_REASONS = {
  dated: "the notice gives the exam's date",
  dayAhead: "the notice gives an exam day ahead",
  noNotice: "the exam has no notice to check",
  noOrganizerDays: "no learner waits on the organizer's days",
} as const;

function listDays(days: string[]): string {
  return days.map((day) => formatDay(new Date(day))).join(", ");
}

function FoundDays({ lookup }: { lookup: ExamDaysLookupView }) {
  if (!lookup.checkedAt) {
    return "Never looked up";
  }

  if (lookup.found === "official") {
    return `The exam days: ${listDays(lookup.days)}`;
  }

  if (lookup.found === "estimate") {
    return lookup.days.length > 0
      ? `An estimate, from ${listDays(lookup.days)}`
      : "An estimate, with no exam day";
  }

  return lookup.found === "nothing" ? "No days on an official source" : "—";
}

async function NextLookup({ next }: { next: ExamDaysLookupView["next"] }) {
  const timeZone = await getAdminTimeZone();

  if (next.status === "ready") {
    return (
      <StateMark state="ready" tone="done">
        Looks up the exam days
      </StateMark>
    );
  }

  if (next.status === "waiting") {
    return (
      <StateMark className="whitespace-normal" state="waiting" tone="waiting">
        {`Skips the lookup until ${formatDateTime(next.at, { timeZone })}`}
      </StateMark>
    );
  }

  if (next.reason === "ownExam") {
    return null;
  }

  return (
    <StateMark className="whitespace-normal" state="skipped" tone="off">
      {`Skips the lookup: ${SKIP_REASONS[next.reason]}`}
    </StateMark>
  );
}

async function ExamDaysLookupSection({ examBlueprintId }: { examBlueprintId: string }) {
  const timeZone = await getAdminTimeZone();
  const lookup = await getExamDaysLookup(examBlueprintId);

  if (!lookup || (lookup.next.status === "skipped" && lookup.next.reason === "ownExam")) {
    return null;
  }

  return (
    <AdminSection title="Exam days lookup">
      <DetailFields>
        <DetailField label="Last looked up" mono={false}>
          {lookup.checkedAt ? formatDateTime(lookup.checkedAt, { timeZone }) : "Never"}
        </DetailField>
        <DetailField label="Found" mono={false}>
          <FoundDays lookup={lookup} />
        </DetailField>
        {lookup.started ? (
          <DetailField label="Last started" mono={false}>
            {lookup.started.stopped ? (
              <StateMark className="whitespace-normal" state="failed">
                {`${formatDateTime(lookup.started.at, { timeZone })}, stopped before it found anything`}
              </StateMark>
            ) : (
              <StateMark className="whitespace-normal" state="running">
                {`${formatDateTime(lookup.started.at, { timeZone })}, still looking`}
              </StateMark>
            )}
          </DetailField>
        ) : null}
        <DetailField label="Check now" mono={false}>
          <NextLookup next={lookup.next} />
        </DetailField>
      </DetailFields>
    </AdminSection>
  );
}

/** Whether Zoonk looked up the organizer's days, what it found, and whether Check now looks again. */
export function ExamDaysLookup({ examBlueprintId }: { examBlueprintId: string }) {
  return (
    <Suspense fallback={<AdminSectionSkeleton />}>
      <ExamDaysLookupSection examBlueprintId={examBlueprintId} />
    </Suspense>
  );
}
