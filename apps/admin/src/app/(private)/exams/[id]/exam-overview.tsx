import { AdminCheckDate } from "@/components/admin-check-date";
import { AdminSection } from "@/components/admin-section";
import { CopyLinkButton } from "@/components/copy-link-button";
import { DetailField, DetailFields } from "@/components/detail-field";
import { Link } from "@/components/link";
import { STAT_TILES_CLASS, StatTile } from "@/components/stat-tile";
import { StateMark } from "@/components/state-mark";
import { type AdminExam } from "@/data/exams/get-exam";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { countryName } from "@/lib/country-name";
import { getCoursePageUrl } from "@/lib/course-page-url";
import { formatCount, formatDateTime, formatDay } from "@/lib/format";
import { languageName } from "@/lib/language-filter";
import { LINK_CLASS } from "@/lib/link-class";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { examEditionSchema } from "@zoonk/core/library/exams/blueprint-contract";
import { parsePlanGraph } from "@zoonk/core/plans/path/plan-state";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { BrainCircuitIcon, CalendarIcon, ListChecksIcon, TargetIcon } from "lucide-react";
import { formatExamDate } from "../_utils/format-exam-date";

/** How far the exam's day is from staff's today, in whole calendar days. */
function daysAway({
  examDate,
  now,
  timeZone,
}: {
  examDate: Date;
  now: Date;
  timeZone: string;
}): string {
  const today = getDateInTimeZone({ date: now, timeZone });
  const days = Math.round((examDate.getTime() - today.getTime()) / MS_PER_DAY);

  if (days === 0) {
    return "Today";
  }

  return days > 0 ? `In ${formatCount(days, "day")}` : `${formatCount(-days, "day")} ago`;
}

export async function ExamTotals({ exam }: { exam: AdminExam }) {
  const [now, timeZone] = await Promise.all([getRequestInstant(), getAdminTimeZone()]);
  const skills = exam.skillGraph ? parsePlanGraph(exam.skillGraph.graph).skills.length : 0;

  return (
    <div className={STAT_TILES_CLASS}>
      <StatTile
        icon={<TargetIcon />}
        title="Goals"
        value={exam.totals.goals.toLocaleString("en")}
      />

      <StatTile
        icon={<ListChecksIcon />}
        title="Practice questions"
        value={exam.totals.items.toLocaleString("en")}
      />

      <StatTile
        detail={exam.skillGraph ? null : <StateMark state="planned">Not written yet</StateMark>}
        href={exam.skillGraph ? `/exams/${exam.id}?tab=graph` : undefined}
        icon={<BrainCircuitIcon />}
        title="Skills"
        value={skills.toLocaleString("en")}
      />

      <StatTile
        detail={
          exam.examDate ? (
            daysAway({ examDate: exam.examDate, now, timeZone })
          ) : (
            <StateMark state="planned">No date</StateMark>
          )
        }
        icon={<CalendarIcon />}
        title="Exam date"
        value={exam.examDate ? formatDay(exam.examDate) : "—"}
      />
    </div>
  );
}

/**
 * The dates the notice gives, in its own words. When it lists none, the registration deadline:
 * the exam's own date is the tile above.
 */
export function ExamEditionDates({ exam }: { exam: AdminExam }) {
  const edition = examEditionSchema.safeParse(exam.edition).data;
  const dates = edition?.dates ?? [];

  if (dates.length === 0 && !exam.registrationEndsAt) {
    return null;
  }

  return (
    <AdminSection title={edition?.year ? `The ${edition.year} edition` : "This edition"}>
      <DetailFields>
        {dates.length > 0 ? (
          dates.map((date) => (
            <DetailField
              key={`${date.kind}-${date.date}-${date.label}`}
              label={date.label}
              mono={false}
            >
              {formatExamDate(new Date(date.date))}
              {date.startTime ? `, ${date.startTime}` : null}
            </DetailField>
          ))
        ) : (
          <DetailField label="Registration ends" mono={false}>
            {formatExamDate(exam.registrationEndsAt)}
          </DetailField>
        )}
      </DetailFields>
    </AdminSection>
  );
}

/** Its page in each language, once there is one: the header copies the only one's link. */
export function ExamPages({ exam }: { exam: AdminExam }) {
  if (exam.pages.length === 0) {
    return null;
  }

  return (
    <AdminSection title={exam.pages.length > 1 ? "Pages" : "Page"}>
      <DetailFields>
        {exam.pages.map((page) => (
          <DetailField key={page.id} label={languageName(page.language)} mono={false}>
            <span className="flex flex-wrap items-center justify-between gap-2">
              <Link className={LINK_CLASS} href={`/courses/${page.id}`}>
                {page.title}
              </Link>
              {page.isPublished ? (
                <CopyLinkButton link={getCoursePageUrl(page)} name={page.title} />
              ) : (
                <StateMark state="archived">Hidden</StateMark>
              )}
            </span>
          </DetailField>
        ))}
      </DetailFields>
    </AdminSection>
  );
}

export function ExamChecking({ exam }: { exam: AdminExam }) {
  return (
    <AdminSection title="Checking for changes">
      <DetailFields>
        <DetailField label="Official notice">
          {exam.source ? (
            <Link className={LINK_CLASS} href={`/sources/${exam.source.id}`}>
              {exam.source.title ?? "Private upload"}
            </Link>
          ) : (
            "—"
          )}
        </DetailField>
        <DetailField label="Next check" mono={false}>
          <AdminCheckDate date={exam.nextCheckAt} kind="next-check" />
        </DetailField>
      </DetailFields>
    </AdminSection>
  );
}

export async function ExamDetails({ exam }: { exam: AdminExam }) {
  const timeZone = await getAdminTimeZone();

  return (
    <AdminSection title="Details">
      <DetailFields>
        <DetailField label="Identity key">{exam.identityKey}</DetailField>
        <DetailField label="Board">{exam.board}</DetailField>
        <DetailField label="Role">{exam.role || "—"}</DetailField>
        <DetailField label="Country">{countryName(exam.country)}</DetailField>
        <DetailField label="Language">{languageName(exam.language)}</DetailField>
        <DetailField label="Good until" mono={false}>
          {exam.validUntil ? formatDateTime(exam.validUntil, { timeZone }) : null}
        </DetailField>
        <DetailField label="Created" mono={false}>
          {formatDateTime(exam.createdAt, { timeZone })}
        </DetailField>
        <DetailField label="Updated" mono={false}>
          {formatDateTime(exam.updatedAt, { timeZone })}
        </DetailField>
      </DetailFields>
    </AdminSection>
  );
}
