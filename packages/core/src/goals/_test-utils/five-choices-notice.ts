/** What a notice that asks five-choice questions says about its format, as the reading keeps it. */
export const FIVE_CHOICES_NOTICE = {
  documents: [{ sourceId: "notice", text: "The exam has five options per question." }],
  formats: [
    {
      count: null,
      countPassage: null,
      description: "Five choices",
      document: 1,
      entry: null,
      kind: "multipleChoice" as const,
      markingPassage: null,
      options: 5,
      partialCredit: null,
      passage: "five options per question",
      sections: [],
      select: null,
    },
  ],
};
