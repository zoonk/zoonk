import { AdminSection, AdminSectionSkeleton } from "@/components/admin-section";
import { DetailField, DetailFields } from "@/components/detail-field";
import { StateMark } from "@/components/state-mark";
import { getExamDaysLookup } from "@/data/exams/get-exam-days-lookup";
import { formatDateTime, formatDay } from "@/lib/format";
import { type ExamDaysLookupView } from "@zoonk/core/library/exams/record-exam-days";
import { Suspense } from "react";

const SKIP_REASONS = {
  dayAhead: "the notice gives an exam day ahead",
  examPassed: "the exam day passed, so it looks for the next notice",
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

  return lookup.found === "nothing" ? "No days an official source states" : "—";
}

function NextLookup({ next }: { next: ExamDaysLookupView["next"] }) {
  if (next.status === "ready") {
    return (
      <StateMark state="ready" tone="done">
        Looks the days up
      </StateMark>
    );
  }

  if (next.status === "waiting") {
    return (
      <StateMark className="whitespace-normal" state="waiting" tone="waiting">
        {`Skips it until ${formatDateTime(next.at)}: they were looked up less than a day before`}
      </StateMark>
    );
  }

  if (next.reason === "ownExam") {
    return null;
  }

  return (
    <StateMark className="whitespace-normal" state="skipped" tone="off">
      {`Skips it: ${SKIP_REASONS[next.reason]}`}
    </StateMark>
  );
}

async function ExamDaysLookupSection({ examBlueprintId }: { examBlueprintId: string }) {
  const lookup = await getExamDaysLookup(examBlueprintId);

  if (!lookup || (lookup.next.status === "skipped" && lookup.next.reason === "ownExam")) {
    return null;
  }

  return (
    <AdminSection title="Exam days lookup">
      <DetailFields>
        <DetailField label="Last looked up" mono={false}>
          {lookup.checkedAt ? formatDateTime(lookup.checkedAt) : "Never"}
        </DetailField>
        <DetailField label="Found" mono={false}>
          <FoundDays lookup={lookup} />
        </DetailField>
        {lookup.startedAt ? (
          <DetailField label="Running" mono={false}>
            <StateMark className="whitespace-normal" state="running">
              {`Started ${formatDateTime(lookup.startedAt)}, nothing found yet`}
            </StateMark>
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
