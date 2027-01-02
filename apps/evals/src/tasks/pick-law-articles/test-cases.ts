import { type TestCase } from "@/lib/types";
import { type PickLawArticlesParams } from "@zoonk/ai/tasks/lesson-laws/pick-law-articles";
import { LC_1111_2010_INDEX, PART_107_INDEX } from "./law-indexes";

/** Article names as the index writes them. */
export type PickLawArticlesExpected = { includes: string[]; leavesOut: string[] };

type PickLawArticlesInput = Omit<PickLawArticlesParams, "model" | "reasoning" | "useFallback">;

const LC_1111 = {
  index: LC_1111_2010_INDEX,
  isPrivate: false,
  law: "Lei Complementar nº 1.111/2010 (São Paulo)",
};

const PART_107 = { index: PART_107_INDEX, isPrivate: false, law: "14 CFR Part 107" };

export const TEST_CASES: TestCase<PickLawArticlesExpected, PickLawArticlesInput>[] = [
  {
    expected: {
      includes: ["Artigo 8°", "Artigo 9°", "Artigo 13", "Artigo 14", "Artigo 21", "Artigo 22"],
      leavesOut: ["Artigo 35", "Artigo 49", "Artigo 50"],
    },
    id: "pt-plano-de-carreiras-no-article-named",
    userInput: {
      ...LC_1111,
      description:
        "Aplicar as regras de cargos, carreiras e desenvolvimento funcional dos servidores do TJSP previstas na Lei Complementar paulista nº 1.111/2010.",
      skills: ["Aplicar o plano de carreiras do TJSP"],
    },
  },
  {
    expected: {
      includes: ["Artigo 13", "Artigo 14", "Artigo 16", "Artigo 19"],
      leavesOut: ["Artigo 8°", "Artigo 22", "Artigo 29", "Artigo 37"],
    },
    id: "pt-section-named",
    userInput: {
      ...LC_1111,
      description: "As regras da Seção I do Capítulo VI, sobre a progressão dos servidores.",
      skills: ["Aplicar as regras da progressão"],
    },
  },
  {
    expected: {
      includes: ["§ 107.29", "§ 107.51"],
      leavesOut: ["§ 107.5", "§ 107.77", "§ 107.160"],
    },
    id: "en-drone-operating-limits",
    userInput: {
      ...PART_107,
      description:
        "Apply the speed, altitude, visibility and cloud-clearance limits, and what flying at night requires.",
      skills: ["Apply small UAS operating limitations", "Fly legally at night"],
    },
  },
];
