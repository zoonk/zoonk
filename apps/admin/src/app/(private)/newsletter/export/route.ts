import { readNewsletterSubscribersForExport } from "@/data/newsletter/list-newsletter-subscribers";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { parseNewsletterFilters } from "../_utils/newsletter-list-params";

const HEADER = ["email", "locale", "source", "subscribed_at"];

/**
 * RFC 4180: a field with a comma, a quote or a line break is quoted, its quotes doubled. Values stay
 * exact, with no spreadsheet-formula guard, since a newsletter tool imports the file.
 */
function csvField(value: string): string {
  return /[",\r\n]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function csvLine(fields: string[]): string {
  return `${fields.map((field) => csvField(field)).join(",")}\r\n`;
}

/** Streams the file a batch at a time, so a long list never sits whole in memory. */
function csvStream(rows: ReturnType<typeof readNewsletterSubscribersForExport>) {
  const encoder = new TextEncoder();
  let headerSent = false;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (!headerSent) {
        headerSent = true;
        controller.enqueue(encoder.encode(csvLine(HEADER)));
        return;
      }

      const next = await rows.next();

      if (next.done) {
        controller.close();
        return;
      }

      const { email, locale, source, subscribedAt } = next.value;

      controller.enqueue(
        encoder.encode(csvLine([email, locale, source, subscribedAt.toISOString()])),
      );
    },
  });
}

/** Every address the Newsletter page lists under the same search and filters, across all its pages. */
export async function GET(request: Request) {
  await requireAdminRouteAccess();

  const { searchParams } = new URL(request.url);
  const filters = parseNewsletterFilters(Object.fromEntries(searchParams));
  const day = toIsoDay(new Date());

  return new Response(csvStream(readNewsletterSubscribersForExport(filters)), {
    headers: {
      "cache-control": "private, no-store",
      "content-disposition": `attachment; filename="zoonk-newsletter-${day}.csv"`,
      "content-type": "text/csv; charset=utf-8",
    },
  });
}
