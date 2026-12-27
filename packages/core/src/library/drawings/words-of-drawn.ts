import { type DrawnExplanation } from "./drawn-contract";

/** What a drawn screen says, in plain words, for whatever shows or reads a screen's text alone. */
export function wordsOfDrawn(drawn: DrawnExplanation): string {
  switch (drawn.kind) {
    case "still":
      return drawn.text;
    case "try":
      return drawn.works.line;
    case "uses":
      return [drawn.text, ...drawn.rows.map(({ does, name }) => `- **${name}**: ${does}`)].join(
        "\n",
      );
    case "tool":
    case "watch":
      return `${drawn.text}\n\n${drawn.after}`;
    default:
      return drawn satisfies never;
  }
}
