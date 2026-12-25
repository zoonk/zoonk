export function examEdition(date: string) {
  return {
    check: null,
    citations: [],
    dates: [
      {
        citation: { passage: "Exam day", sourceId: "notice" },
        date,
        kind: "exam",
        label: "Exam",
        startTime: null,
      },
    ],
    noticeUrl: null,
    questionCount: null,
    sourceHash: null,
    timeZone: "UTC",
    year: 2020,
  };
}
