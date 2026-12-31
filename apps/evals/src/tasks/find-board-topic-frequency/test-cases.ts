import { type TestCase } from "@/lib/types";
import { type FindBoardTopicFrequencyParams } from "@zoonk/ai/tasks/research/find-board-topic-frequency";
import { type FindTopicFrequencyExpected } from "../find-topic-frequency/task";

type FindBoardTopicFrequencyCase = TestCase<
  FindTopicFrequencyExpected,
  FindBoardTopicFrequencyParams
>;

const TODAY = "2026-12-30";

const FGV = "Fundação Getulio Vargas (FGV)";

const CONSTITUTIONAL = "Noções de Direito Constitucional e de Regimento Interno da Câmara";

const RIGHTS =
  "Direitos e garantias fundamentais: direitos e deveres individuais e coletivos, direitos sociais, nacionalidade, direitos políticos e partidos políticos";

export const TEST_CASES: FindBoardTopicFrequencyCase[] = [
  // A prep course that counted FGV's Portuguese questions puts reading comprehension at a third.
  {
    expected: {
      found: ["Língua Portuguesa"],
      notHigh: [],
      notLow: ["1. Compreensão e interpretação de textos de gêneros variados"],
    },
    id: "pt-tjpb-fgv-portugues",
    origin: "production",
    userInput: {
      board: FGV,
      exam: "Concurso do Tribunal de Justiça da Paraíba (TJPB), Analista Judiciário",
      subjects: [
        {
          name: "Língua Portuguesa",
          topics: [
            "1. Compreensão e interpretação de textos de gêneros variados",
            "2 Reconhecimento de tipos e gêneros textuais",
            "3 Domínio da ortografia oficial",
            "4.1 Emprego de elementos de referenciação, substituição e repetição, de conectores e de outros elementos de sequenciação textual",
            "4.2 Emprego de tempos e modos verbais",
            "5.1 Emprego das classes de palavras",
            "5.2 Relações de coordenação entre orações e entre termos da oração",
            "5.3 Relações de subordinação entre orações e entre termos da oração",
            "5.4 Emprego dos sinais de pontuação",
            "5.5 Concordância verbal e nominal",
            "5.6 Regência verbal e nominal",
            "5.7 Emprego do sinal indicativo de crase",
            "5.8 Colocação dos pronomes átonos",
            "6.1 Significação das palavras",
            "6.4 Reescrita de textos de diferentes gêneros e níveis de formalidade",
            "6.5. Redação Oficial",
          ],
        },
      ],
      today: TODAY,
    },
  },
  // Cebraspe asks rights ten times as much as the founding principles. When the page it picks shows
  // only the ten most asked themes, none of those is `low`, the last one included.
  {
    expected: {
      found: [CONSTITUTIONAL],
      notHigh: [
        "2 Princípios fundamentais",
        "7.4 Administração e economia interna (arts. 262 a 273)",
      ],
      notLow: [RIGHTS],
    },
    id: "pt-camara-cebraspe-constitucional",
    origin: "production",
    userInput: {
      board: "Cebraspe",
      exam: "Concurso Público da Câmara dos Deputados, Analista Legislativo",
      subjects: [
        {
          name: CONSTITUTIONAL,
          topics: [
            "1 Constituição Federal de 1988: conceito, contexto histórico, características, estrutura do texto",
            "2 Princípios fundamentais",
            RIGHTS,
            "3 Organização do Estado: organização políticoadministrativa, União, estados, municípios, Distrito Federal e territórios",
            "4 Administração pública: disposições gerais, servidores públicos civis e militares",
            "5 Poder Legislativo: o Congresso Nacional e suas Casas (atribuições, competências, reuniões e comissões)",
            "7.2 Sessões da Câmara (arts. 65 a 94)",
            "7.4 Administração e economia interna (arts. 262 a 273)",
          ],
        },
      ],
      today: TODAY,
    },
  },
  // Only this exam asks how it guards its own buildings and people, so no other exam ranks it.
  {
    expected: { found: [], notHigh: [], notLow: [], onlyFound: true },
    id: "pt-bacen-fgv-seguranca-institucional",
    origin: "production",
    userInput: {
      board: FGV,
      exam: "Concurso do Banco Central do Brasil, Técnico",
      subjects: [
        {
          name: "Segurança Institucional",
          topics: [
            "1. Noções de gerenciamento de riscos operacionais aplicados à segurança: conceitos de identificação e classificação de ativos, vulnerabilidades, ameaças, probabilidades, impactos e alternativas de mitigação",
            "2. Continuidade de negócios e gerenciamento de crises aplicados à segurança",
            "3. Prevenção de fraudes e delitos internos",
            "4. Inteligência competitiva: métodos e técnicas aplicados à segurança corporativa",
            "5. Segurança da informação e das comunicações: comportamento seguro do usuário; gestão de riscos de segurança da informação e comunicações; ameaças mais comuns no ambiente digital",
          ],
        },
      ],
      today: TODAY,
    },
  },
  // SSC's other 10+2 exam, the CHSL, asked 286 number series and 302 codes in 3,421 questions, one
  // of word building and none of emotional intelligence.
  {
    expected: {
      found: ["General Intelligence"],
      notHigh: ["Emotional Intelligence", "Word Building"],
      notLow: ["Coding and de-coding", "Number Series"],
    },
    id: "en-ssc-selection-post-general-intelligence",
    userInput: {
      board: "Staff Selection Commission (SSC)",
      exam: "SSC Selection Posts Examination, Higher Secondary (10+2) level",
      subjects: [
        {
          name: "General Intelligence",
          topics: [
            "Semantic Analogy",
            "Symbolic operations",
            "Symbolic/Number Analogy",
            "Figural Analogy",
            "Space Orientation",
            "Venn Diagrams",
            "Symbolic/Number Classification",
            "Drawing inferences",
            "Punched hole/pattern-folding & unfolding",
            "Number Series",
            "Figural Series",
            "Embedded figures",
            "Critical Thinking",
            "Problem Solving",
            "Emotional Intelligence",
            "Word Building",
            "Social Intelligence",
            "Coding and de-coding",
            "Numerical operations",
          ],
        },
      ],
      today: TODAY,
    },
  },
];
