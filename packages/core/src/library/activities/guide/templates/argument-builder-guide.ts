import { type GuideBuilder, finish, row, rows, tap } from "../guide-turns";

export const argumentBuilderGuide: GuideBuilder<"argumentBuilder"> = ({
  content,
  order,
  words,
}) => {
  const { claim, evidence, reasoning } = content.fields;
  const quotes = order(evidence, "evidence");
  const reasons = order(reasoning, "reasoning");
  const proof = evidence.find((item) => item.isStrong);
  const reason = reasoning.find((item) => item.isStrong);

  const proven = [
    row("claim", claim, "plain"),
    row("proof", proof?.quote ?? null, "done", { note: proof?.citation ?? null }),
  ];

  return {
    opening: [rows("none", [row("claim", claim, "plain")])],
    turns: [
      {
        ask: words.quote,
        id: "evidence",
        move: tap(
          quotes.map(({ id, isStrong, quote, why }) => ({
            id,
            isCorrect: isStrong,
            line: why,
            text: quote,
          })),
          words.notHere,
        ),
        scene: [
          rows(
            "none",
            quotes.map(({ citation, id, quote }) => row(id, quote, "plain", { note: citation })),
          ),
        ],
        tell: claim,
      },
      {
        ask: words.quoteWhy,
        id: "reasoning",
        move: tap(
          reasons.map(({ id, isStrong, text, why }) => ({
            id,
            isCorrect: isStrong,
            line: why,
            text,
          })),
          words.notHere,
        ),
        scene: [
          rows("arrow", proven),
          rows(
            "none",
            reasons.map(({ id, text }) => row(id, text, "plain")),
          ),
        ],
        tell: null,
      },
      finish(content, [rows("arrow", [...proven, row("reason", reason?.text ?? null, "done")])]),
    ],
  };
};
