import { AdminSection } from "@/components/admin-section";
import { DetailField, DetailFields } from "@/components/detail-field";
import { GoalKindIcon } from "@/components/goal-kind-icon";
import { getRunAiUsage } from "@/data/ai/get-run-ai-usage";
import { type getLessonQuestion } from "@/data/questions/get-lesson-question";
import { formatUsd } from "@/lib/ai-format";
import { formatDateTime } from "@/lib/format";
import { getAdminQuestionContextLabel, getAdminQuestionPlace } from "@/lib/lesson-question";
import { LINK_CLASS } from "@/lib/link-class";
import Link from "next/link";

type LessonQuestionDetail = NonNullable<Awaited<ReturnType<typeof getLessonQuestion>>>;

/** Where the learner was when they asked, and who they are. */
export function QuestionAskedIn({ question }: { question: LessonQuestionDetail }) {
  const { user } = question.thread;
  const place = getAdminQuestionPlace(question);

  return (
    <AdminSection title="Asked in">
      <DetailFields>
        <DetailField label={place.label}>
          {place.title && place.href ? (
            <Link className={LINK_CLASS} href={place.href} prefetch>
              {place.goalKind ? (
                <GoalKindIcon
                  className="me-1.5 inline-block align-[-0.15em]"
                  kind={place.goalKind}
                />
              ) : null}
              {place.title}
            </Link>
          ) : (
            (place.title ?? "It was removed.")
          )}
        </DetailField>
        <DetailField label="Where">
          {getAdminQuestionContextLabel({
            contextKind: question.contextKind,
            stepNumber: question.stepNumber,
          })}
        </DetailField>
        {place.chapterTitle ? (
          <DetailField label="Chapter">{place.chapterTitle}</DetailField>
        ) : null}
        {place.course ? (
          <DetailField label="Course">
            <Link className={LINK_CLASS} href={`/courses/${place.course.id}`} prefetch>
              {place.course.title}
            </Link>
          </DetailField>
        ) : null}
        <DetailField label="Asked by">
          <Link className={LINK_CLASS} href={`/users/${user.id}`} prefetch>
            {user.name || user.username || "No name"}
          </Link>
          <span className="text-muted-foreground block text-xs">{user.email}</span>
        </DetailField>
      </DetailFields>
    </AdminSection>
  );
}

/** Which model answered and what the answer cost. */
export async function QuestionWrittenBy({ question }: { question: LessonQuestionDetail }) {
  const usage = question.runId ? await getRunAiUsage(question.runId) : null;

  return (
    <AdminSection title="Written by">
      <DetailFields>
        <DetailField label="Model">{question.model ?? question.requestedModel}</DetailField>
        <DetailField label="Provider">{question.provider}</DetailField>
        <DetailField label="Input tokens">{usage?.inputTokens.toLocaleString("en")}</DetailField>
        <DetailField label="Output tokens">{usage?.outputTokens.toLocaleString("en")}</DetailField>
        <DetailField label="Cost">
          {usage?.costUsd === null || usage?.costUsd === undefined
            ? null
            : formatUsd(usage.costUsd, "detailed")}
        </DetailField>
        <DetailField label="Finish reason">{question.finishReason}</DetailField>
        <DetailField label="Updated" mono={false}>
          {formatDateTime(question.updatedAt)}
        </DetailField>
      </DetailFields>
    </AdminSection>
  );
}
