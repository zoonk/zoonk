import { describe, expect, it } from "vitest";
import { type CheckedGraphSkill, findSkillGraphProblems } from "./skill-graph-checks";
import { toSkillNameKey } from "./skill-name-keys";

function skill(overrides: Partial<CheckedGraphSkill> & { key: string }): CheckedGraphSkill {
  return {
    area: "Informática",
    description: `${overrides.key} description`,
    name: `Use skill ${overrides.key}${overrides.key}`,
    phase: 1,
    prerequisites: [],
    topics: [],
    ...overrides,
  };
}

function codes(skills: CheckedGraphSkill[], exam = true) {
  return findSkillGraphProblems({ exam, skills }).map((problem) => problem.code);
}

describe(findSkillGraphProblems, () => {
  it("passes a graph with hard dependencies, notice topics first and distinct names", () => {
    expect(
      codes([
        skill({ key: "redes", name: "Explicar redes de computadores", topics: ["1 Redes"] }),
        skill({ key: "internet", prerequisites: ["redes"], topics: ["2 Internet"] }),
        skill({ key: "seguranca", topics: ["3 Segurança"] }),
      ]),
    ).toStrictEqual([]);
  });

  it("finds prerequisite cycles", () => {
    expect(
      codes([skill({ key: "a", prerequisites: ["b"] }), skill({ key: "b", prerequisites: ["a"] })]),
    ).toContain("cycle");
  });

  it("finds a subject chained in textbook order and chains too long to follow", () => {
    const chained = ["a", "b", "c", "d", "e", "f"].map((key, index, keys) =>
      skill({
        area: "Direito Tributário",
        key,
        prerequisites: index === 0 ? [] : [keys[index - 1]!],
        topics: [`${index + 1} Tópico`],
      }),
    );

    expect(codes(chained)).toStrictEqual(["textbookChain"]);

    // A learn goal from zero may build in long chains, but never past the limit.
    expect(codes(chained, false)).toStrictEqual([]);

    const long = Array.from({ length: 14 }, (_, index) =>
      skill({
        area: `Area ${index % 3}`,
        key: `s${index}`,
        prerequisites: index === 0 ? [] : [`s${index - 1}`],
      }),
    );

    expect(codes(long, false)).toStrictEqual(["deepChain"]);
  });

  it("finds a skill beyond the notice that opens a subject the notice lists topics for", () => {
    expect(
      codes([
        skill({ key: "formatos", name: "Distinguir formatos de registros digitais" }),
        skill({ key: "metadados", prerequisites: ["formatos"], topics: ["7.1 Metadados"] }),
        skill({ key: "redes", topics: ["1 Redes"] }),
      ]),
    ).toStrictEqual(["offNoticeFirst"]);
  });

  it("finds supporting skills nothing needs", () => {
    expect(
      codes(
        [
          skill({ key: "answer", name: "Answer the question", prerequisites: ["meaning"] }),
          skill({ key: "meaning", name: "Read what it measures", supporting: true }),
          skill({ key: "survey", name: "Survey the whole field", supporting: true }),
        ],
        false,
      ),
    ).toStrictEqual(["orphanSupport"]);
  });

  it("finds skills whose names differ only in articles", () => {
    expect(
      codes([
        skill({ key: "a", name: "Calcular juros compostos", topics: ["1 Juros"] }),
        skill({ key: "b", name: "Calcular os juros compostos", topics: ["1 Juros"] }),
        skill({
          key: "c",
          name: "Avaliar a validade de negócios jurídicos",
          topics: ["2 Negócios"],
        }),
        skill({ key: "d", name: "Avaliar negócios jurídicos e prazos", topics: ["2 Negócios"] }),
      ]),
    ).toStrictEqual(["nearDuplicate"]);
  });

  it("keeps inverse actions and distinct Library identities separate", () => {
    expect(
      codes([
        skill({ key: "forward", name: "Converter frações em decimais" }),
        skill({ key: "reverse", name: "Converter decimais em frações" }),
        skill({ key: "library-a", libraryId: "a", name: "Converter frações em decimais" }),
        skill({ key: "library-b", libraryId: "b", name: "Converter frações em decimais" }),
      ]),
    ).not.toContain("nearDuplicate");

    expect(
      codes([
        skill({ key: "a", libraryId: "shared", name: "Original name" }),
        skill({ key: "b", libraryId: "shared", name: "Another name" }),
      ]),
    ).toContain("nearDuplicate");
  });

  it("finds em dashes, placeholders and Markdown in what learners read", () => {
    expect(
      codes([
        skill({ key: "a", name: "Ler gráficos — barras e linhas", topics: ["1 Gráficos"] }),
        skill({ description: "TODO", key: "b", topics: ["2 Tabelas"] }),
        skill({ key: "c", name: "Ler **tabelas", topics: ["3 Tabelas"] }),
      ]),
    ).toStrictEqual(["emDash", "placeholder", "markdown"]);
  });

  it("names the skills each problem is about", () => {
    const chained = ["a", "b", "c", "d", "e", "f"].map((key, index, keys) =>
      skill({
        area: "Direito Tributário",
        key,
        prerequisites: index === 0 ? [] : [keys[index - 1]!],
        topics: [`${index + 1} Tópico`],
      }),
    );

    const problems = findSkillGraphProblems({
      exam: true,
      skills: [...chained, skill({ description: "TODO", key: "g", topics: ["7 Tópico"] })],
    });

    expect(problems.map(({ code, keys }) => [code, keys])).toStrictEqual([
      ["textbookChain", ["a", "b", "c", "d", "e", "f"]],
      ["placeholder", ["g"]],
    ]);

    const long = Array.from({ length: 14 }, (_, index) =>
      skill({ key: `s${index}`, prerequisites: index === 0 ? [] : [`s${index - 1}`] }),
    );

    const [deep] = findSkillGraphProblems({ exam: false, skills: long });

    expect(deep?.keys).toStrictEqual(long.map((item) => item.key).toReversed());
  });

  it("doesn't count a career's closing work, one outcome skill after another, as a deep chain", () => {
    const field = Array.from({ length: 10 }, (_, index) =>
      skill({ key: `s${index}`, prerequisites: index === 0 ? [] : [`s${index - 1}`] }),
    );

    const closing = ["project", "caseStudy", "portfolio", "resume", "applications"].map(
      (key, index, keys) =>
        skill({ key, outcome: true, prerequisites: [index === 0 ? "s9" : keys[index - 1]!] }),
    );

    expect(codes([...field, ...closing], false)).toStrictEqual([]);
  });
});

describe(toSkillNameKey, () => {
  it("keys a name by ordered words, without articles, prepositions, case or accents", () => {
    expect(toSkillNameKey("Calcular os Juros Compostos.")).toBe(
      toSkillNameKey("calcular juros compostos"),
    );

    expect(toSkillNameKey("Calcular juros simples")).not.toBe(
      toSkillNameKey("Calcular juros compostos"),
    );

    expect(toSkillNameKey("Converter frações em decimais")).not.toBe(
      toSkillNameKey("Converter decimais em frações"),
    );
  });
});
