import { fileResponse } from "@/lib/file-response";
import { getHistoryWords } from "@/lib/history-words";
import { runTeamsCapability } from "@zoonk/core/teams/access/run-teams-capability";
import { readHistory } from "@zoonk/core/teams/settings/history";
import { toCsvLine } from "@zoonk/utils/csv";
import { type SupportedLocale, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";

async function readPage(company: string, after?: string) {
  const answer = await runTeamsCapability({
    capability: readHistory,
    company,
    sent: after ? { after } : {},
  });

  return answer.status === "ready" ? readHistory.output.parse(answer.data) : null;
}

type Page = NonNullable<Awaited<ReturnType<typeof readPage>>>;

async function* writeHistory({
  company,
  first,
  locale,
}: {
  company: string;
  first: Page;
  locale: SupportedLocale;
}) {
  const words = await getHistoryWords(locale);
  yield toCsvLine(words.columns);

  for (let page: Page | null = first; page;) {
    yield page.entries
      .map((entry) => toCsvLine([entry.at.toISOString(), words.toWho(entry), words.toWhat(entry)]))
      .join("");

    // oxlint-disable-next-line no-await-in-loop -- Each page starts where the one before it ended.
    page = page.next ? await readPage(company, page.next) : null;
  }
}

/** The same history the page shows, as a table, whole. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/[lang]/c/[company]/settings/history/export">,
) {
  const { company, lang } = await params;
  const first = await readPage(company);

  return first
    ? fileResponse(writeHistory({ company, first, locale: getSupportedLocaleFromLanguage(lang) }), {
        name: `${company}-history.csv`,
        type: "text/csv",
      })
    : new Response(null, { status: 404 });
}
