import { AdminNameCell } from "@/components/admin-name-cell";
import { AdminTableRow } from "@/components/admin-table-row";
import { AdminUserCell } from "@/components/admin-user-cell";
import { GoalKindIcon } from "@/components/goal-kind-icon";
import { StateMark } from "@/components/state-mark";
import { type ListedLessonQuestion } from "@/data/questions/list-lesson-questions";
import { formatDate } from "@/lib/format";
import { getAdminQuestionPlace } from "@/lib/lesson-question";
import { TableCell } from "@zoonk/ui/components/table";
import { markdownToPlainText } from "@zoonk/utils/markdown-text";

function PlaceLines({ detail, title }: { detail: React.ReactNode; title: React.ReactNode }) {
  return (
    <>
      <span className="text-foreground block truncate">{title}</span>
      {detail ? <span className="block truncate text-xs">{detail}</span> : null}
    </>
  );
}

const GOAL_PLACE_LABELS: Partial<Record<ListedLessonQuestion["thread"]["kind"], string>> = {
  mock: "Mock exam",
  plan: "Plan",
  subject: "Subject",
};

/**
 * What holds the place on top (a course or a goal), the place under it: its kind, then its name
 * when it has one.
 */
function QuestionPlaceCell({ question }: { question: ListedLessonQuestion }) {
  const place = getAdminQuestionPlace(question);

  if (!place.title) {
    return <span className="text-faint">{place.label} removed</span>;
  }

  if (place.goalKind) {
    return (
      <PlaceLines
        detail={GOAL_PLACE_LABELS[question.thread.kind] ?? place.label}
        title={
          <>
            <GoalKindIcon className="me-1.5 inline-block align-[-0.15em]" kind={place.goalKind} />
            {place.title}
          </>
        }
      />
    );
  }

  if (place.course) {
    return <PlaceLines detail={`${place.label} · ${place.title}`} title={place.course.title} />;
  }

  if (place.label === "Practice question") {
    return <PlaceLines detail={null} title={place.label} />;
  }

  return <PlaceLines detail={place.label} title={place.title} />;
}

/** An answered question shows only its date; one that failed or is still being written says so. */
function QuestionAskedCell({ question }: { question: ListedLessonQuestion }) {
  return (
    <>
      {formatDate(question.createdAt)}
      {question.status === "completed" ? null : (
        <StateMark className="block text-xs" state={question.status} />
      )}
    </>
  );
}

function getAnswerNote(question: ListedLessonQuestion) {
  if (question.answer) {
    return markdownToPlainText(question.answer);
  }

  return question.status === "failed" ? null : "No answer yet";
}

export function QuestionRow({ question }: { question: ListedLessonQuestion }) {
  const { user } = question.thread;

  return (
    <AdminTableRow>
      <AdminNameCell
        href={`/questions/${question.id}`}
        note={getAnswerNote(question)}
        title={question.question}
      />
      <AdminUserCell opensRow={false} user={user} userId={user.id} />
      <TableCell>
        <QuestionPlaceCell question={question} />
      </TableCell>
      <TableCell>
        <QuestionAskedCell question={question} />
      </TableCell>
    </AdminTableRow>
  );
}
