import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { type ExamDaysFinding, findExamDays } from "@zoonk/ai/tasks/research/find-exam-days";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { safeAsync } from "@zoonk/utils/error";
import { PermanentDocumentError } from "../sources/fetch-document";
import { readExamDocument } from "../sources/read-page";
import { type ReadScan } from "../sources/read-public-pdf";
import { type ResearchAnalytics } from "../sources/research-analytics";
import { storeWebSource } from "../sources/web-sources";
import { type ExamDaysLookup } from "./record-exam-days";

type TimetableScan = { contentHash: string; pages: Awaited<ReturnType<ReadScan>> };

export async function researchExamDays({
  analytics,
  lookup,
  readScan,
  weekly,
}: {
  analytics: ResearchAnalytics;
  lookup: ExamDaysLookup;
  readScan: ReadScan;
  weekly: boolean;
}): Promise<{ finding: ExamDaysFinding; scan?: TimetableScan }> {
  const scans = new Map<string, TimetableScan>();

  const { data } = await findExamDays({
    ...lookup,
    analytics,
    readPage: async (url) => {
      const page = await readExamDocument(url, async (input) => {
        const known = scans.get(url);

        const pages =
          known?.contentHash === input.contentHash ? known.pages : await readScan(input);

        scans.set(url, { contentHash: input.contentHash, pages });
        return pages;
      });

      const scan = scans.get(url);

      if (scan) {
        scans.set(page.url, scan);
      }

      return page;
    },
    serviceTier: chooseServiceTier({ wait: weekly ? "later" : "soon" }),
    today: toIsoDay(new Date()),
  });

  return { finding: data, scan: data.source ? scans.get(data.source.url) : undefined };
}

/** A document that can't be downloaded can't vouch for the days, so the finding records nothing. */
export async function storeExamDaysSource({
  language,
  readScan,
  scan,
  source,
}: {
  language: string;
  readScan: ReadScan;
  scan?: TimetableScan;
  source: { title: string | null; url: string };
}): Promise<string | null> {
  const { data, error } = await safeAsync(() =>
    storeWebSource({
      kind: "official",
      language,
      publisher: null,
      readScan: async (input) =>
        scan?.contentHash === input.contentHash ? scan.pages : readScan(input),
      title: source.title ?? source.url,
      topic: "exam",
      url: source.url,
    }),
  );

  if (error instanceof PermanentDocumentError) {
    return null;
  }

  if (error) {
    throw error;
  }

  return data.id;
}
