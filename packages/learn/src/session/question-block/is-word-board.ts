export function isWordBoard(question: { capsuleKey?: string | null }) {
  return question.capsuleKey === "wordMeanings";
}
