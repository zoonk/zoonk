import { AdminNameCell } from "@/components/admin-name-cell";
import { AdminTableRow } from "@/components/admin-table-row";
import { AdminUserCell } from "@/components/admin-user-cell";
import { GoalKindIcon } from "@/components/goal-kind-icon";
import { StateMark } from "@/components/state-mark";
import { type ListedLessonQuestion } from "@/data/questions/list-lesson-questions";
import { formatDate } from "@/lib/format";
import { getAdminQuestionContextLabel, getAdminQuestionPlace } from "@/lib/lesson-question";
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

/** What holds the place on top (a course or a goal), the place itself under it. */
function QuestionPlaceCell({ question }: { question: ListedLessonQuestion }) {
  const place = getAdminQuestionPlace(question);

  if (!place.title) {
    return <span className="text-faint">{place.label} removed</span>;
  }

  if (place.goalKind) {
    return (
      <PlaceLines
        detail={getAdminQuestionContextLabel({
          contextKind: question.contextKind,
          stepNumber: null,
        })}
        title={
          <>
            <GoalKindIcon className="me-1.5 inline-block align-[-0.15em]" kind={place.goalKind} />
            {place.title}
          </>
        }
      />
    );
  }

  if (place.label === "Lesson" || place.label === "Chapter") {
    return place.course ? (
      <PlaceLines detail={place.title} title={place.course.title} />
    ) : (
      <PlaceLines detail={place.label} title={place.title} />
    );
  }

  if (place.label === "Call") {
    return <PlaceLines detail={place.label} title={place.title} />;
  }

  return <PlaceLines detail={null} title={place.label} />;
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
