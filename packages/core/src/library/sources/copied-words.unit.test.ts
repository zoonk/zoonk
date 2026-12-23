import { describe, expect, it } from "vitest";
import { findCopiedRuns } from "./copied-words";

const SOURCE =
  "Combine com a criança quais informações podem ser compartilhadas e converse sobre o que fazer quando alguém pede uma foto, o endereço ou o nome da escola.";

describe(findCopiedRuns, () => {
  it("finds a passage lifted from a source, whatever its marks and capitals", () => {
    const text =
      "Antes de tudo: COMBINE com a criança, quais informações podem ser compartilhadas e converse sobre o que fazer. Depois brinque.";

    expect(findCopiedRuns({ sources: SOURCE, text })).toStrictEqual([
      "COMBINE com a criança, quais informações podem ser compartilhadas e converse sobre o que fazer",
    ]);
  });

  it("lets the same fact be said in other words, sharing a few with the source", () => {
    const text =
      "Alguém pede uma foto ou o nome da escola. A turma decide junta o que fazer quando isso acontece.";

    expect(findCopiedRuns({ sources: SOURCE, text })).toStrictEqual([]);
  });
});
