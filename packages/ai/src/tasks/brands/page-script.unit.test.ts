import { describe, expect, it } from "vitest";
import { countLinesInAnotherScript } from "./page-script";

const count = (language: string, ...lines: string[]) =>
  countLinesInAnotherScript({ language, lines });

describe(countLinesInAnotherScript, () => {
  it("finds a page its readers can't read, and lets through one with a name in it", () => {
    expect(count("tr", "川辺の宿で何をしたいですか?", "Nehir kıyısında dinlenmek")).toBe(1);
    expect(count("ko", "川を眺めながら静かに休む", "강을 보며 조용히 쉬기")).toBe(1);
    expect(count("ja", "Rest by the river", "GitHubに写真を載せる", "露天風呂")).toBe(1);
    expect(count("pt", "Assar pão em casa", "")).toBe(0);
  });
});
