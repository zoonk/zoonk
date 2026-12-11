import { AdminNameCell } from "@/components/admin-name-cell";
import { AdminTableRow } from "@/components/admin-table-row";
import { StateMark } from "@/components/state-mark";
import { type ListedFeedbackMessage } from "@/data/feedback/list-feedback-messages";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { TableCell } from "@zoonk/ui/components/table";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import {
  feedbackStatusLabels,
  getFeedbackLearnerLabel,
  getFeedbackOrigin,
  getFeedbackPlatform,
  getFeedbackSubject,
} from "../_utils/feedback-labels";

/** Who wrote: their name and the address a reply goes to. */
function sender({ email, user }: ListedFeedbackMessage): string {
  return (
    [user ? getFeedbackLearnerLabel(user) : null, email].filter(Boolean).join(FACT_SEPARATOR) ||
    "Unknown sender"
  );
}

/** A row leads with the message's own first line, so staff can pick what to open. */
export async function MessageRow({
  message,
  showState,
}: {
  message: ListedFeedbackMessage;
  showState: boolean;
}) {
  const timeZone = await getAdminTimeZone();
  const { context } = message;
  const subject = getFeedbackSubject(context);
  const screen = getFeedbackOrigin(context);

  const origin = [
    screen && `Sent from the ${screen.toLowerCase()} screen`,
    getFeedbackPlatform(context),
  ]
    .filter(Boolean)
    .join(FACT_SEPARATOR);

  return (
    <AdminTableRow>
      <AdminNameCell
        href={`/feedback/messages/${message.id}`}
        note={sender(message)}
        title={<span className="line-clamp-1">{message.message}</span>}
      />
      {showState ? (
        <TableCell>
          <StateMark state={message.status}>{feedbackStatusLabels[message.status]}</StateMark>
        </TableCell>
      ) : null}
      <TableCell>
        <span className="text-foreground block truncate">{subject}</span>
        {origin ? <span className="block truncate text-xs">{origin}</span> : null}
      </TableCell>
      <TableCell>{formatDate(message.createdAt, { timeZone })}</TableCell>
    </AdminTableRow>
  );
}
