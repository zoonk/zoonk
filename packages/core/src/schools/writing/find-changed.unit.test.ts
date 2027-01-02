import { describe, expect, it } from "vitest";
import { findChanged } from "./find-changed";

const BEFORE = "Feira de ciências reúne a escola\n\nOs alunos mostraram 12 projetos. Rute gostou.";

function read(text: string) {
  return findChanged({ before: BEFORE, language: "pt", text }).map(({ end, start }) =>
    text.slice(start, end),
  );
}

describe(findChanged, () => {
  it("finds what was added and what was put another way, and nothing that only moved or got more space", () => {
    expect(read(BEFORE)).toStrictEqual([]);
    expect(read("Rute gostou.\n\n\nOs alunos  mostraram 12 projetos.")).toStrictEqual([]);

    expect(
      read(
        "Feira de ciências reúne a escola\n\nOs alunos mostraram 12 projetos no pátio. Rute gostou. A feira é de todo ano.",
      ),
    ).toStrictEqual(["Os alunos mostraram 12 projetos no pátio.", "A feira é de todo ano."]);
  });

  it("goes line by line where a poem has no full stops", () => {
    const text = "o sol\na lua nova\no mar";

    expect(
      findChanged({ before: "o sol\na lua\no mar", language: "pt", text }).map(({ end, start }) =>
        text.slice(start, end),
      ),
    ).toStrictEqual(["a lua nova"]);
  });
});
