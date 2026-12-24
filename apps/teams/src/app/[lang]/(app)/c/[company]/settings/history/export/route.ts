import { csvLine } from "@/lib/csv";
import { getHistoryWords } from "@/lib/history-words";
import { runTeamsCapability } from "@zoonk/core/teams/access/run-teams-capability";
import { readHistory } from "@zoonk/core/teams/settings/history";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";

/** The same history the page shows, as a table, whole. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/[lang]/c/[company]/settings/history/export">,
) {
  const { company, lang } = await params;

  const read = async (after?: string) => {
    const answer = await runTeamsCapability({
      capability: readHistory,
      company,
      sent: after ? { after } : {},
    });

    return answer.status === "ready" ? readHistory.output.parse(answer.data) : null;
  };

  const first = await read();

  if (!first) {
    return new Response(null, { status: 404 });
  }

  const words = await getHistoryWords(getSupportedLocaleFromLanguage(lang));
  const encoder = new TextEncoder();

  const toLines = ({ entries }: typeof first) =>
    entries
      .map((entry) => csvLine([entry.at.toISOString(), words.toWho(entry), words.toWhat(entry)]))
      .join("");

  const next: { page: typeof first | null } = { page: first };

  // Written as it's read, so years of it never sit whole in memory.
  const file = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (!next.page) {
        controller.close();
        return;
      }

      controller.enqueue(encoder.encode(toLines(next.page)));
      next.page = next.page.next ? await read(next.page.next) : null;
    },
    start(controller) {
      controller.enqueue(encoder.encode(`\uFEFF${csvLine(words.columns)}`));
    },
  });

  return new Response(file, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${company}-history.csv"`,
      "Content-Type": "text/csv; charset=utf-8",
    },
  });
}
