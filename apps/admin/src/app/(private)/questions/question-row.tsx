import { AdminNameCell } from "@/components/admin-name-cell";
import { AdminTableRow } from "@/components/admin-table-row";
import { AdminUserCell } from "@/components/admin-user-cell";
import { StateMark } from "@/components/state-mark";
import { type ListedLessonQuestion } from "@/data/questions/list-lesson-questions";
import { formatDate } from "@/lib/format";
import { getAdminQuestionContextLabel, getAdminQuestionPlace } from "@/lib/lesson-question";
import { TableCell } from "@zoonk/ui/components/table";
import { markdownToPlainText } from "@zoonk/utils/markdown-text";

/** The course over the lesson, or the goal or chapter, the question was asked in. */
function QuestionPlaceCell({ question }: { question: ListedLessonQuestion }) {
  const place = getAdminQuestionPlace(question);

  if (!place.title) {
    return <span className="text-faint">{place.label} removed</span>;
  }

  if (place.label === "Lesson") {
    return (
      <>
        <span className="text-foreground block truncate">{place.course?.title ?? place.title}</span>
        {place.course ? <span className="block truncate text-xs">{place.title}</span> : null}
      </>
    );
  }

  return (
    <>
      <span className="text-foreground block truncate">
        {place.label === "Practice question" ? place.label : place.title}
      </span>
      <span className="block truncate text-xs">
        {getAdminQuestionContextLabel({ contextKind: question.contextKind, stepNumber: null })}
      </span>
    </>
  );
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

  return question.status === "failed" ? "No answer" : "No answer yet";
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
