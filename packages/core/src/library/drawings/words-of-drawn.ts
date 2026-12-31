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

/**
 * Everything a drawn screen can say, line by line, for whatever has to read all of it. What a try calls wrong is marked
 * as a question's wrong answer is.
 */
export function linesOfDrawn(drawn: DrawnExplanation): string[] {
  switch (drawn.kind) {
    case "still":
      return [drawn.text];
    case "tool":
    case "watch":
      return [drawn.text, drawn.word, drawn.after];
    case "try":
      return [
        ...(drawn.text ? [drawn.text] : []),
        drawn.ask,
        `✓ ${drawn.works.word}`,
        drawn.works.line,
        ...[...drawn.misses, ...(drawn.other ? [drawn.other] : [])].flatMap(({ line, word }) => [
          `✗ ${word}`,
          line,
        ]),
      ];
    case "uses":
      return [drawn.text, ...drawn.rows.map(({ does, name }) => `${name}: ${does}`)];
    default:
      return drawn satisfies never;
  }
}
