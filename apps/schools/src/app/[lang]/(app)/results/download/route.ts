import { toFileName } from "@/lib/records/list-record-files";
import { readAskedReport } from "@/lib/workbook/asked-report";
import { getReportWords } from "@/lib/workbook/report-words";
import {
  makeClassWorkbook,
  makeSchoolWorkbook,
  makeTownWorkbook,
} from "@/lib/workbook/report-workbooks";
import { WORKBOOK_TYPE, type Workbook, writeWorkbook } from "@/lib/workbook/write-workbook";
import { takeClassReport } from "@zoonk/core/schools/results/export-class-report";
import { takeSchoolReport } from "@zoonk/core/schools/results/export-results";
import { takeTownResults } from "@zoonk/core/schools/results/export-town";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type NextRequest } from "next/server";

/** A large school's students are read a class at a time while it's sent. */
export const maxDuration = 300;

/** Null for what isn't theirs to take. */
async function readWorkbook(
  asked: ReturnType<typeof readAskedReport>,
  locale: ReturnType<typeof getSupportedLocaleFromLanguage>,
): Promise<Workbook | null> {
  const words = await getReportWords(locale);

  if (asked?.of === "class") {
    const { of: _of, ...own } = asked;
    const answer = await takeClassReport({ ...own, language: locale });
    return answer.status === "ready" ? makeClassWorkbook(answer.data, words) : null;
  }

  if (asked?.of === "school") {
    const { of: _of, ...own } = asked;
    const answer = await takeSchoolReport({ ...own, language: locale });
    return answer.status === "ready" ? makeSchoolWorkbook(answer.data, words) : null;
  }

  if (asked) {
    const { of: _of, ...own } = asked;
    const answer = await takeTownResults({ ...own, language: locale });
    return answer.status === "ready" ? makeTownWorkbook(answer.data, words) : null;
  }

  return null;
}

/** Made while it downloads and kept nowhere, in the language of the page it was pressed on. */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/[lang]/results/download">,
) {
  const { lang } = await params;

  const workbook = await readWorkbook(
    readAskedReport(request.nextUrl.searchParams),
    getSupportedLocaleFromLanguage(lang),
  );

  if (!workbook) {
    return new Response(null, { status: 404 });
  }

  return new Response(writeWorkbook(workbook), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${toFileName(workbook.title)}.xlsx`)}`,
      "Content-Type": WORKBOOK_TYPE,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
