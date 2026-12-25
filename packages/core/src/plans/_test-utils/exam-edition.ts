const DEFAULT_YEAR = 2020;

export function examDay(date: string) {
  const citation = { passage: "", sourceId: "notice" };
  return { citation, date, kind: "exam", label: "Exam", startTime: null };
}

export function examEdition({
  days,
  year = DEFAULT_YEAR,
  ...overrides
}: {
  days: readonly string[];
  expectedFrom?: { checkedAt: string; dates: ReturnType<typeof examDay>[] };
  noticeUrl?: string;
  questionCount?: number;
  timeZone?: string;
  year?: number;
}) {
  return {
    check: null,
    citations: [],
    dates: days.map((date) => examDay(date)),
    noticeUrl: null,
    questionCount: null,
    sourceHash: null,
    timeZone: null,
    year,
    ...overrides,
  };
}
