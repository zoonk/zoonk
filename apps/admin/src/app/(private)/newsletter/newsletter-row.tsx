import { AdminNameCell } from "@/components/admin-name-cell";
import { AdminTableRow } from "@/components/admin-table-row";
import { type listNewsletterSubscribers } from "@/data/newsletter/list-newsletter-subscribers";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { languageName } from "@/lib/language-filter";
import { TableCell } from "@zoonk/ui/components/table";
import { NEWSLETTER_SOURCE_LABELS } from "./_utils/newsletter-list-params";
import { UnsubscribeNewsletterForm } from "./unsubscribe-newsletter-form";

export async function NewsletterRow({
  subscriber,
}: {
  subscriber: Awaited<ReturnType<typeof listNewsletterSubscribers>>["subscribers"][number];
}) {
  const timeZone = await getAdminTimeZone();

  return (
    <AdminTableRow>
      <AdminNameCell title={subscriber.email} />
      <TableCell>{languageName(subscriber.locale)}</TableCell>
      <TableCell>{NEWSLETTER_SOURCE_LABELS[subscriber.source]}</TableCell>
      <TableCell className="text-muted-foreground">
        {formatDate(subscriber.subscribedAt, { timeZone })}
      </TableCell>
      <TableCell className="text-right">
        <UnsubscribeNewsletterForm email={subscriber.email} subscriberId={subscriber.id} />
      </TableCell>
    </AdminTableRow>
  );
}
