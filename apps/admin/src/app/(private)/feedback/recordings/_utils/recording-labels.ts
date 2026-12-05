import { readEnumQueryParam } from "@/lib/query-param";
import { type SpokenTakeLabel } from "@zoonk/core/spoken-takes/spoken-take-contract";
import { MS_PER_DAY } from "@zoonk/utils/date";

/** The queue opens on what waits, so "To label" is the view with no query. */
export const RECORDING_VIEWS = ["unlabeled", "labeled"] as const;

export type RecordingView = (typeof RECORDING_VIEWS)[number];

export function parseRecordingView(params: Partial<Record<string, string | string[]>>) {
  return readEnumQueryParam({ allowed: RECORDING_VIEWS, value: params.view }) ?? "unlabeled";
}

export const RECORDING_LABELS: Record<SpokenTakeLabel, string> = {
  notUnderstandable: "Not understandable",
  understandable: "Understandable",
  unusable: "Unusable",
};

/** Under a week left: the recording goes before the queue reaches it unless someone labels it. */
const SOON_DAYS = 7;

function daysUntil(date: Date, now: Date): number {
  return Math.max(0, Math.ceil((date.getTime() - now.getTime()) / MS_PER_DAY));
}

/** `now` is the request's instant (`getRequestInstant`), never the clock read during a render. */
export function isDeletedSoon(deletesAt: Date, now: Date): boolean {
  return daysUntil(deletesAt, now) < SOON_DAYS;
}

export function formatDaysLeft(deletesAt: Date, now: Date): string {
  const days = daysUntil(deletesAt, now);

  if (days === 0) {
    return "Today";
  }

  return days === 1 ? "1 day" : `${String(days)} days`;
}

const segmenters = new Map<string, Intl.Segmenter>();

/** The sentence cut at the language's own word breaks, so a sentence written without spaces splits too. */
export function segmentSentence({ language, text }: { language: string; text: string }) {
  const segmenter =
    segmenters.get(language) ?? new Intl.Segmenter(language, { granularity: "word" });

  segmenters.set(language, segmenter);
  return [...segmenter.segment(text)];
}

/** Words are compared as a listener hears them: case aside. */
export function wordKey(word: string): string {
  return word.toLocaleLowerCase();
}
