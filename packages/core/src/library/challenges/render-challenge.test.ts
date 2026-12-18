import { challengeCaseFixture } from "@zoonk/testing/fixtures/challenge-contents";
import { brazilRegionsMapFixture } from "@zoonk/testing/fixtures/map-visuals";
import { describe, expect, it } from "vitest";
import { getCaseProgress } from "../simulations/chapter-case-run";
import { listCasePaths } from "../simulations/chapter-case-validate";
import { toChapterCase } from "./challenge-case";
import { renderChallengeMap } from "./render-challenge";

describe("challenge review rendering", () => {
  it("lists every route using the same case the learner plays", () => {
    const value = toChapterCase(challengeCaseFixture());
    const paths = listCasePaths(value).paths ?? [];

    expect(paths.length).toBeGreaterThan(1);

    for (const path of paths) {
      expect(getCaseProgress(value, path.choices)).toMatchObject({
        outcome: { id: path.run.outcome.id },
        status: "ended",
      });
    }

    const rendered = renderChallengeMap({ summary: ["Check the evidence."], value });

    expect(rendered.pathCount).toBe(paths.length);
    expect(rendered.text.match(/## Decision /gu)).toHaveLength(value.beats.length);
    expect(rendered.text).toContain("Check the evidence.");
    expect(rendered.text).toContain('Choice ship (graded strong, leads to "shipped")');
  });

  it("lists a map's classes with their places and values where the learner reads it", () => {
    const base = toChapterCase(challengeCaseFixture());
    const visual = { ...brazilRegionsMapFixture(), source: "IBGE, PNAD Contínua 2022" };

    const rendered = renderChallengeMap({
      summary: [],
      value: {
        ...base,
        beats: base.beats.map((beat, index) => (index === 0 ? { ...beat, visual } : beat)),
      },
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

  it("clamps meters at each choice before applying the next effect", () => {
    const base = challengeCaseFixture();

    const value = toChapterCase({
      ...base,
      meters: [{ goodWhen: "high" as const, id: "evidence", label: "Evidence", start: 90 }],
      nodes: base.nodes.map((node) => ({
        ...node,
        choices: node.choices.map((choice) => ({
          ...choice,
          effects: [{ change: node.id === base.startNodeId ? 50 : -50, meter: "evidence" }],
        })),
      })),
    });

    const rendered = renderChallengeMap({ summary: [], value });

    expect(rendered.text).toContain("Meters: meter1 +50");
    expect(rendered.text).toContain("meter1 50");
    expect(rendered.text).not.toContain("meter1 90");
  });
});
