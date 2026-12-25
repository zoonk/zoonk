import { describe, expect, it } from "vitest";
import { graphSkill } from "../_test-utils/graph-skill";
import { type SkillGraph } from "./normalize-skill-graph";
import { findTwinCandidates, mergeSkillTwins } from "./skill-twins";

describe(findTwinCandidates, () => {
  it("asks about earlier skills of the same area whose names act on the same thing", () => {
    const skills = [
      graphSkill({ key: "graficos", name: "Interpretar gráficos e tabelas" }),
      graphSkill({ key: "generos", name: "Distinguir tipos e gêneros textuais" }),
      graphSkill({ key: "ler", name: "Ler e comparar dados em gráficos e tabelas" }),
      graphSkill({ key: "coesao", name: "Analisar a coesão do texto" }),
      graphSkill({ area: "Matemática", key: "estatistica", name: "Ler gráficos de barras" }),
      graphSkill({ key: "textos", name: "Classificar gêneros textuais" }),
    ];

    expect(
      findTwinCandidates(skills).map(({ siblings, skill: asked }) => [
        asked.key,
        siblings.map((sibling) => sibling.key),
      ]),
    ).toStrictEqual([
      ["ler", ["graficos"]],
      ["textos", ["generos"]],
    ]);
  });
});

describe(mergeSkillTwins, () => {
  const graph: SkillGraph = {
    courses: [
      { countrySpecific: false, key: "portugues", levels: ["intermediate"], title: "Português" },
    ],
    estimatedHours: 1.2,
    skills: [
      graphSkill({
        key: "graficos",
        name: "Interpretar gráficos e tabelas",
        topics: ["1 Gráficos"],
      }),
      graphSkill({
        key: "coesao",
        name: "Analisar a coesão do texto",
        prerequisites: ["graficos"],
      }),
      graphSkill({
        key: "ler",
        name: "Ler e comparar dados em gráficos e tabelas",
        outcome: true,
        phase: 2,
        prerequisites: ["coesao"],
        topics: ["2 Tabelas"],
      }),
      graphSkill({ key: "resumo", name: "Resumir textos", phase: 2, prerequisites: ["ler"] }),
    ],
  };

  it("keeps optional strategy when twins collapse the phase it used", () => {
    const extra = graphSkill({
      area: "Estratégia de prova",
      key: "tempo",
      name: "Distribuir o tempo",
      phase: 2,
    });

    const merged = mergeSkillTwins({
      graph: {
        ...graph,
        extraSkills: [extra],
        skills: graph.skills.filter((item) => item.topics.length > 0),
      },
      twins: new Map([["ler", "graficos"]]),
    });

    expect(merged.skills.map((item) => item.key)).toStrictEqual(["graficos"]);
    expect(merged.extraSkills).toStrictEqual([{ ...extra, phase: 1 }]);
  });

  it("merges a twin into the earlier graphSkill, which takes its edges, topics and outcome", () => {
    const merged = mergeSkillTwins({ graph, twins: new Map([["ler", "graficos"]]) });

    expect(merged.skills.map((item) => [item.key, item.prerequisites])).toStrictEqual([
      ["graficos", []],
      ["coesao", ["graficos"]],
      ["resumo", ["graficos"]],
    ]);

    // The twin needed the graphSkill that needs it: that edge would close a loop, so it goes.
    expect(merged.skills[0]).toMatchObject({ outcome: true, topics: ["1 Gráficos", "2 Tabelas"] });
    expect(merged.estimatedHours).toBe(0.9);
  });
});
