import { challengeCaseFixture } from "@zoonk/testing/fixtures/challenge-contents";
import { brazilRegionsMapFixture } from "@zoonk/testing/fixtures/map-visuals";
import { describe, expect, it } from "vitest";
import { listChallengePaths, walkChallenge } from "./challenge-graph";
import { renderChallengeMap } from "./render-challenge";

describe("challenge review rendering", () => {
  it("lists every route using the same graph the learner walks", () => {
    const content = challengeCaseFixture();
    const paths = listChallengePaths(content);

    expect(paths.length).toBeGreaterThan(1);

    for (const path of paths) {
      const walk = walkChallenge(
        content,
        path.steps.map((step) => step.choice.id),
      );

      expect(walk).toMatchObject({ ending: { id: path.endingId }, status: "ended" });
    }

    const rendered = renderChallengeMap({ ...content, summary: ["Check the evidence."] });

    expect(rendered.pathCount).toBe(paths.length);
    expect(rendered.text.match(/## Decision /gu)).toHaveLength(content.nodes.length);
    expect(rendered.text).toContain("Check the evidence.");
  });

  it("lists a map's classes with their places and values where the learner reads it", () => {
    const base = challengeCaseFixture();
    const visual = { ...brazilRegionsMapFixture(), source: "IBGE, PNAD Contínua 2022" };

    const rendered = renderChallengeMap({
      ...base,
      nodes: base.nodes.map((node) => (node.id === base.startNodeId ? { ...node, visual } : node)),
      summary: [],
    });

    expect(rendered.text).toContain(
      [
        "  Map: Analfabetismo de 15 anos ou mais, 2022",
        "  Até 6%: Centro-Oeste 4.2%, Sudeste 2.9%, Sul 2.8%",
        "  Mais de 6%: Nordeste 11.7%, Norte 6.4%",
        "  Source: IBGE, PNAD Contínua 2022",
      ].join("\n"),
    );
  });
});
