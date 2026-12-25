export const CALL_FEEDBACK = {
  communication: "Você perguntou se o apartamento estava livre.",
  corrections: [
    {
      occurrences: [{ better: "Is it available?", said: "It is available?" }],
      why: "Em perguntas, o verbo vem antes do sujeito.",
    },
  ],
  pronunciation: [],
  strength: null,
};

/** The review names each quote's line; what a call keeps doesn't. */
export const CALL_REVIEW = {
  ...CALL_FEEDBACK,
  corrections: CALL_FEEDBACK.corrections.map((correction) => ({
    ...correction,
    occurrences: correction.occurrences.map((occurrence) => ({ ...occurrence, line: 2 })),
  })),
};
