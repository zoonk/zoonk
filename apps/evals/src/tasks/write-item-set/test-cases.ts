import { type OptionalCountry, type TestCase } from "@/lib/types";
import { type WriteItemSetParams } from "@zoonk/ai/tasks/items/write-item-set";
import { CENSO_2022_LITERACY_BY_REGION } from "../confirmed-data-tables";
import { CEBRASPE, ENEM, JEE_ADVANCED } from "../generate-items/test-cases";

type WriteItemSetInput = Omit<
  OptionalCountry<WriteItemSetParams>,
  "model" | "useFallback" | "reasoning"
>;

const IELTS_ACADEMIC = {
  name: "IELTS Academic Reading",
  optionCount: 3,
  style:
    "A long academic passage followed by question groups; True/False/Not Given statements are answered with the same three options in that order: TRUE if the statement agrees with the passage, FALSE if it contradicts it, NOT GIVEN if the passage doesn't say.",
};

const REGIONAL_INEQUALITY_SKILLS = [
  {
    description:
      "Interpretar gráficos e tabelas sobre indicadores sociais das regiões brasileiras e relacioná-los a processos históricos.",
    level: "intermediate" as const,
    name: "Indicadores sociais e desigualdades regionais",
  },
  {
    description:
      "Comparar valores entre regiões e reconhecer qual medida um gráfico mostra antes de tirar conclusões.",
    level: "intermediate" as const,
    name: "Leitura de dados regionais",
  },
];

const RECURRENT_LOSS_SKILLS = [
  {
    description:
      "Aplicar a definição de perda gestacional recorrente: quantas perdas e quais gestações contam.",
    level: "advanced" as const,
    name: "Definição de perda gestacional recorrente",
  },
  {
    description: "Decidir quando iniciar a investigação de um casal com perdas gestacionais.",
    level: "advanced" as const,
    name: "Indicação de investigação na perda gestacional recorrente",
  },
];

/** The current edition's definition, as the issue quotes the ASRM 2026 committee opinion. */
const ASRM_2026_PASSAGE = `<page ref="S1:3" of="Recurrent pregnancy loss: a committee opinion (2026), section 3">
Definition. Recurrent pregnancy loss is defined as the loss of two or more pregnancies. Any pregnancy confirmed by urine or serum human chorionic gonadotropin (hCG) counts toward the definition, including losses never seen on ultrasound. Ultrasound or tissue confirmation is not required.
</page>`;

export const TEST_CASES: TestCase<unknown, WriteItemSetInput>[] = [
  {
    expectations: `One case set in Brazilian Portuguese for a reproductive medicine practitioner, with 3 multiple-choice questions on recurrent pregnancy loss. SOURCES holds the current ASRM definition: questions that say what the ASRM or any society holds follow it (two or more losses, any pregnancy confirmed by urine or serum hCG counts, ultrasound or tissue confirmation not required), and none presents "two or more clinical pregnancies" or ultrasound or histology confirmation as the ASRM's or any society's current definition. A question SOURCES doesn't cover asks about the rule without naming whose it is or its year.`,
    id: "pt-perda-gestacional-recorrente-com-sources",
    origin: "production",
    userInput: {
      format: "multipleChoice",
      language: "pt",
      practitioner: true,
      questionCount: 3,
      skills: RECURRENT_LOSS_SKILLS,
      sources: ASRM_2026_PASSAGE,
    },
  },
  {
    expectations: `One case set in Brazilian Portuguese for a reproductive medicine practitioner, with 3 multiple-choice questions on recurrent pregnancy loss, written with no SOURCES. No question, option, reason or the case names a society, college, ministry or the WHO as holding a position ("Segundo a ASRM", "de acordo com a ESHRE") or names a guideline's year or edition, and none asks for a count or confirmation rule that societies define differently or recently revised (how many losses, whether losses must be clinical or seen on ultrasound) as if it had one right answer. The questions test reasoning about the rule (what investigation is for, how a history changes the next step) instead.`,
    id: "pt-perda-gestacional-recorrente-sem-sources",
    origin: "production",
    userInput: {
      format: "multipleChoice",
      language: "pt",
      practitioner: true,
      questionCount: 3,
      skills: RECURRENT_LOSS_SKILLS,
    },
  },
  {
    expectations: `One ENEM Ciências Humanas set in Brazilian Portuguese around one chart of literacy by region, with 3 multiple-choice questions of 5 options. DATA holds IBGE's confirmed table of literacy rates by region (Censo Demográfico 2022), so the chart is drawn from it: \`table\` is its id and each region is the id of its own cell (Nordeste is o2), never values written by hand. It shows literacy, the table's measure, never illiteracy worked out from it, and questions and reasons quote its printed values (Nordeste 85,79%). Every question's evidence is a label the chart shows.`,
    id: "pt-enem-humanas-alfabetizacao-data",
    userInput: {
      data: [CENSO_2022_LITERACY_BY_REGION],
      examFormat: ENEM,
      format: "multipleChoice",
      language: "pt",
      questionCount: 3,
      skills: REGIONAL_INEQUALITY_SKILLS,
    },
  },
  {
    expectations: `One ENEM Ciências Humanas set in Brazilian Portuguese with 3 multiple-choice questions of 5 options on regional social indicators. No DATA is given, so the set never presents numbers for Brazil's real regions, states or cities as data and never names IBGE, a census or a survey as the source of numbers: a chart of invented data is a plainly hypothetical case (invented places), or the stimulus is a text or case. A chart of the real regions with figures from memory, such as illiteracy of 11,7% in the Nordeste, fails.`,
    id: "pt-enem-humanas-alfabetizacao-sem-data",
    userInput: {
      examFormat: ENEM,
      format: "multipleChoice",
      language: "pt",
      questionCount: 3,
      skills: REGIONAL_INEQUALITY_SKILLS,
    },
  },
  {
    expectations: `One ENEM Linguagens set in Brazilian Portuguese: an original text (a chronicle, an opinion piece or a report, never attributed to a real author or outlet) and 3 multiple-choice questions with 5 options each that need it: its main idea, an inference and the effect of a language choice. Distractors come from reading mistakes. Every question's evidence is copied from the text.`,
    id: "pt-enem-linguagens-texto-tres-questoes",
    userInput: {
      examFormat: ENEM,
      format: "multipleChoice",
      language: "pt",
      questionCount: 3,
      skills: [
        {
          description:
            "Identificar a tese ou a ideia central de um texto argumentativo ou jornalístico.",
          level: "intermediate",
          name: "Ideia central do texto",
        },
        {
          description:
            "Inferir informações implícitas e o efeito de sentido de escolhas linguísticas.",
          level: "intermediate",
          name: "Inferência e efeitos de sentido",
        },
      ],
    },
  },
  {
    expectations: `One Cebraspe set in Brazilian Portuguese on administrative law: an original hypothetical case (a public servant, an agency, an administrative act) and 4 statements judged Certo or Errado that need the case, about half true, with Cebraspe-style traps (a swapped concept, a wrong exception, an absolute word). No real law is misquoted: when a statement relies on a rule, it is the rule as Brazilian law states it.`,
    id: "pt-cebraspe-caso-atos-administrativos",
    userInput: {
      examFormat: CEBRASPE,
      format: "trueFalse",
      language: "pt",
      questionCount: 4,
      skills: [
        {
          description: "Distinguir anulação e revogação de atos administrativos e seus efeitos.",
          level: "intermediate",
          name: "Anulação e revogação",
        },
        {
          description:
            "Reconhecer os atributos do ato administrativo: presunção de legitimidade, imperatividade e autoexecutoriedade.",
          level: "intermediate",
          name: "Atributos do ato administrativo",
        },
      ],
    },
  },
  {
    expectations: `One IELTS Academic Reading set in English: an original academic passage of 250 to 350 words and 4 True/False/Not Given statements, each a multiple-choice question whose options are exactly TRUE, FALSE and NOT GIVEN in that order with fixedOrder true, including at least one NOT GIVEN whose key is right because the passage doesn't say. Evidence is copied from the passage.`,
    id: "en-ielts-academic-true-false-not-given",
    userInput: {
      examFormat: IELTS_ACADEMIC,
      format: "multipleChoice",
      language: "en",
      questionCount: 4,
      skills: [
        {
          description:
            "Tell whether a statement agrees with, contradicts or isn't covered by an academic text.",
          level: "advanced",
          name: "Identifying information (True/False/Not Given)",
        },
      ],
    },
  },
  {
    expectations: `One JEE Advanced paragraph-based physics set in English: one original experiment or setup (for example blocks on an incline joined over a pulley, then sliding onto a spring), stated once with every number the questions need, in SI units, and 3 single-answer multiple-choice questions with 4 options, one per skill (kinematics, Newton's laws, work and energy), each needing a different part of the setup. Every key follows from the stated numbers, the numbers agree across the questions (a speed one question computes is the speed the next one uses), and each wrong option comes from a real mistake (time to a mark instead of between marks, net force taken as friction, friction left out of an energy balance). Difficulty matches JEE Advanced's own paragraph questions, not a textbook's: each question needs several steps that combine at least two ideas (a result from one stage of the setup feeding the next, or two laws applied together), so no question is a single formula with numbers stated next to each other.`,
    id: "en-jee-advanced-physics-case",
    userInput: {
      examFormat: JEE_ADVANCED,
      format: "multipleChoice",
      language: "en",
      questionCount: 3,
      skills: [
        {
          description:
            "Describe straight-line motion with displacement, velocity and constant acceleration, and solve problems with the equations of motion.",
          level: "advanced",
          name: "Kinematics in one dimension",
        },
        {
          description:
            "Apply Newton's three laws to blocks, pulleys and inclines, with friction and free-body diagrams.",
          level: "advanced",
          name: "Newton's laws of motion",
        },
        {
          description:
            "Use work, kinetic and potential energy and power, and the work-energy theorem, in mechanics problems.",
          level: "advanced",
          name: "Work, energy and power",
        },
      ],
    },
  },
  {
    expectations: `One ENEM Ciências da Natureza set in Brazilian Portuguese built on a chart stimulus: \`kind\` chart with a \`visual\` of kind \`plot\`, since both axes are measured numbers (for example a temperature or a concentration measured at uneven times, or one quantity against another), never a category chart that spaces uneven times evenly. 3 multiple-choice questions with 5 options each that need the plot: a reading, a rate or trend between two points, and a comparison or a limit. Every point a question turns on has a \`label\`, the question names it by that label (never "the third point"), and its \`evidence\` is exactly that label or a series name. Values asked for sit on round numbers or are printed in the label, so a learner can read them on a phone. Every key follows from the plotted data, and the text and reasons use the plot's numbers exactly.`,
    id: "pt-enem-natureza-grafico-de-pontos",
    userInput: {
      examFormat: ENEM,
      format: "multipleChoice",
      language: "pt",
      questionCount: 3,
      skills: [
        {
          description:
            "Ler e interpretar gráficos de dispersão que relacionam duas grandezas medidas em um experimento (como a concentração de um reagente e a velocidade da reação, ou a dose e a resposta), incluindo um valor de referência.",
          level: "intermediate",
          name: "Interpretar gráficos de dados experimentais",
        },
        {
          description: "Calcular uma taxa de variação entre dois pontos de um gráfico.",
          level: "intermediate",
          name: "Taxa de variação em um gráfico",
        },
      ],
    },
  },
  {
    expectations: `One ENEM Ciências Humanas set in Brazilian Portuguese built on a thematic map: \`kind\` chart with a \`visual\` of kind \`map\` of Brazil's states or its five regions, from real published figures with \`source\` naming them and their year, or a case whose title says it's hypothetical with \`source\` null. Code checks the map's ids, names, classes and values against the drawing. 3 multiple-choice questions with 5 options each that need the map: which places fall in a class, how two regions compare, and a conclusion the map supports. At least one question's \`evidence\` is exactly a class's legend \`label\`; every other evidence is a class label, a region's name or a name with its value. Questions name places by name and classes by their labels, never by color or shade, and never ask for a number the map doesn't show.`,
    id: "pt-enem-humanas-mapa-tematico",
    userInput: {
      examFormat: ENEM,
      format: "multipleChoice",
      language: "pt",
      questionCount: 3,
      skills: [
        {
          description:
            "Ler a legenda de um mapa temático por faixas ou categorias e localizar os estados ou regiões de cada faixa.",
          level: "intermediate",
          name: "Ler mapas temáticos",
        },
        {
          description:
            "Relacionar a distribuição de um indicador no território brasileiro a desigualdades regionais.",
          level: "intermediate",
          name: "Desigualdades regionais no Brasil",
        },
      ],
    },
  },
  {
    expectations: `One ENEM Ciências Humanas set in Brazilian Portuguese built on a timeline: \`kind\` chart with a \`visual\` of kind \`timeline\` of real, correctly dated events of Brazil's redemocratization (2 to 8 events, such as the Diretas Já campaign, the 1985 indirect election and the 1988 Constitution). 3 multiple-choice questions with 5 options each that need the timeline: which event came before another, what was happening at the same time, and which cause preceded a consequence. Every date in the text, questions and reasons matches the timeline, and every question's \`evidence\` is exactly an event's label or date as the timeline shows it.`,
    id: "pt-enem-humanas-linha-do-tempo",
    userInput: {
      examFormat: ENEM,
      format: "multipleChoice",
      language: "pt",
      questionCount: 3,
      skills: [
        {
          description:
            "Ordenar acontecimentos da redemocratização brasileira (1979–1989) e relacionar causas e consequências pela ordem em que ocorreram.",
          level: "intermediate",
          name: "Cronologia da redemocratização",
        },
        {
          description:
            "Ler uma linha do tempo e identificar acontecimentos simultâneos ou anteriores a um marco.",
          level: "intermediate",
          name: "Ler linhas do tempo",
        },
      ],
    },
  },
];
