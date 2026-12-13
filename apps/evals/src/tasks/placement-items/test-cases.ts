import { type OptionalCountry, type TestCase } from "@/lib/types";
import { type PlacementItemsParams } from "@zoonk/ai/tasks/items/placement-items";
import { ASRM_RECURRENT_LOSS_2026_SOURCES } from "../clinical-guidelines";
import { CEBRASPE, ENEM, SAT_MATH } from "../generate-items/test-cases";

type PlacementItemsInput = Omit<
  OptionalCountry<PlacementItemsParams>,
  "model" | "useFallback" | "reasoning"
>;

type CaseSkill = Omit<PlacementItemsInput["skills"][number], "quickCount" | "tapCount">;

/** Every skill of a case gets the same counts. */
type CaseInput = Omit<PlacementItemsInput, "skills"> & {
  quickCount: number;
  skills: CaseSkill[];
  tapCount: number;
};

/** Mocks and test-outs ask an exam's own format, a few quick questions per skill. */
const EXAM_COUNTS = { quickCount: 2, tapCount: 0 } as const;

const TRUE_FALSE_EXAM_COUNTS = { quickCount: 3, tapCount: 0 } as const;

/** Placement asks one quick question, then three tap questions that confirm it. */
const PLACEMENT_COUNTS = { quickCount: 1, tapCount: 3 } as const;

const CASES: TestCase<unknown, CaseInput>[] = [
  {
    expectations: `Placement questions in Brazilian Portuguese for a reproductive medicine practitioner on recurrent pregnancy loss: one multiple-choice question, then three tap questions (match pairs, an order or "select all that apply"). SOURCES holds the current ASRM committee opinion: any question that says what the ASRM or any society holds follows it (two or more losses; a pregnancy confirmed by urine or blood hCG counts; ultrasound or tissue confirmation not required; biochemical losses count), and none presents "two or more clinical pregnancies", ultrasound or histology confirmation, or waiting for a third loss as the ASRM's or any society's current rule. A question SOURCES doesn't cover asks about the rule without naming whose it is or its year.`,
    id: "pt-perda-gestacional-recorrente-placement-com-sources",
    origin: "production",
    userInput: {
      ...PLACEMENT_COUNTS,
      language: "pt",
      practitioner: true,
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Aplicar a definição de perda gestacional recorrente: quantas perdas e quais gestações contam.",
          level: "advanced",
          name: "Definição de perda gestacional recorrente",
        },
      ],
      sources: ASRM_RECURRENT_LOSS_2026_SOURCES,
    },
  },
  {
    expectations: `Questions in Brazilian Portuguese for three constitutional-law skills (two multiple-choice questions each). Each skill lists the situations its questions in the bank already use (USED_SITUATIONS): no new question may use one of those situations again with other names, places or numbers (a meeting in a public square for the right of assembly; a request for one's own records for habeas data), and a skill's two new questions differ from each other too. Check the legal accuracy against the Constitution's article 5 (XVI, LXXII, LXIX).`,
    id: "pt-constitutional-mock-avoids-used-situations",
    userInput: {
      ...EXAM_COUNTS,
      language: "pt",
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Aplicar o direito de reunião (art. 5º, XVI) a situações concretas: aviso prévio, autorização, armas, local.",
          level: "intermediate",
          name: "Direito de reunião",
          usedSituations: [
            "Moradores de um bairro marcaram uma reunião pacífica em uma praça pública, sem armas, e avisaram a prefeitura com antecedência.",
            "Um grupo quer se reunir em praça pública sem pedir autorização ao poder público.",
          ],
        },
        {
          description:
            "Reconhecer quando cabe habeas data (art. 5º, LXXII) e distingui-lo do mandado de segurança.",
          level: "intermediate",
          name: "Habeas data",
          usedSituations: [
            "Uma pessoa pediu ao órgão público acesso aos próprios dados cadastrais e teve o pedido negado.",
          ],
        },
        {
          description:
            "Reconhecer quando cabe mandado de segurança (art. 5º, LXIX) e seus requisitos.",
          level: "intermediate",
          name: "Mandado de segurança",
        },
      ],
    },
  },
  {
    expectations: `Placement questions in Brazilian Portuguese for three ENEM skills, each skill with two ENEM-style multiple-choice questions (short support text, a command, 5 options, distractors from typical mistakes such as adding successive percentages or misreading a table row). Each question tests only its own skill, and a skill's two questions use different situations, ask different things and never give away each other's answer. Tables go in \`context\` as GFM pipe tables. Every question reads like a typical ENEM question at its level, never like a primary-school exercise.`,
    id: "pt-enem-placement-three-skills",
    userInput: {
      ...EXAM_COUNTS,
      examFormat: ENEM,
      language: "pt",
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Calcular o efeito de aumentos e descontos percentuais aplicados um após o outro.",
          level: "intermediate",
          name: "Aumentos e descontos percentuais sucessivos",
        },
        {
          description:
            "Ler e comparar dados apresentados em tabelas para responder a perguntas sobre valores, diferenças e variações.",
          level: "beginner",
          name: "Leitura de dados em tabelas",
        },
        {
          description:
            "Calcular a energia que um aparelho doméstico consome a partir da potência e do tempo de uso, e quanto isso custa.",
          level: "intermediate",
          name: "Consumo de energia elétrica em casa",
        },
      ],
    },
  },
  {
    expectations: `Placement questions in Brazilian Portuguese for three ENEM skills about large quantities and decimals, each skill with two ENEM-style multiple-choice questions (short support text, a command, 5 options, distractors from typical mistakes). Every number is written the Brazilian way: thousands grouped with a dot (12.500; 40.000.000 or 40 milhões), a decimal comma (3,5; 0,03%), money as R$ 1.250,00, and never a run of digits such as 40000000 or 12500. Options that are values use the same format as the text. Each question tests only its own skill, and a skill's two questions use different situations and never give away each other's answer.`,
    id: "pt-enem-placement-large-numbers",
    userInput: {
      ...EXAM_COUNTS,
      examFormat: ENEM,
      language: "pt",
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Calcular que porcentagem uma parte representa de um total na casa dos milhares ou dos milhões.",
          level: "intermediate",
          name: "Porcentagem de uma parte em um total grande",
        },
        {
          description:
            "Ler, escrever e comparar números na casa dos milhões e dos bilhões, como populações e orçamentos públicos.",
          level: "beginner",
          name: "Leitura e comparação de números grandes",
        },
        {
          description:
            "Calcular valores por pessoa, como gasto ou consumo per capita, dividindo um total grande pela população e arredondando o resultado.",
          level: "intermediate",
          name: "Valores per capita com decimais",
        },
      ],
    },
  },
  {
    expectations: `Placement questions in Brazilian Portuguese for one ENEM test-taking skill: two ENEM-style multiple-choice questions, both set in a situation during the exam, each asking how to handle a question in the exam, with one best option and wrong options that are tempting but worse strategies, never a sound strategy marked wrong because another one is listed as right. The test-taking skill is about scoring well (time, choosing between close options), never the exam day's procedures.`,
    id: "pt-enem-placement-test-taking",
    userInput: {
      ...EXAM_COUNTS,
      examFormat: ENEM,
      language: "pt",
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Decidir entre alternativas próximas e administrar o tempo de uma questão difícil durante a prova.",
          level: "intermediate",
          name: "Decidir entre alternativas e administrar o tempo",
        },
      ],
    },
  },
  {
    expectations: `Placement questions in Brazilian Portuguese for two skills of ENEM's foreign language test in Spanish, the option the learner picked of the exam's choice. As in ENEM, each question's support text is in Spanish (a notice, a chronicle, a website, an ad, a song or another real genre), while the setup, the command, the options, and the reasons are in Brazilian Portuguese. Never English, never a text-free grammar or translation drill, and never a question a reader of Portuguese could answer without understanding the Spanish (distractors come from real misreadings: false friends such as "apenas", "exquisito" or "embarazada", a detail read in isolation, a cognate taken at face value). Check every key against the Spanish text. Each skill has two ENEM-style multiple-choice questions with 5 options; a skill's two questions use different texts.`,
    id: "pt-enem-placement-spanish-option",
    userInput: {
      ...EXAM_COUNTS,
      examFormat: ENEM,
      language: "pt",
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Usar vocabulário, expressões e estruturas linguísticas para entender o tema e a função de textos em espanhol.",
          level: "intermediate",
          name: "Interpretar vocabulário e estruturas de textos em espanhol",
        },
        {
          description:
            "Usar o espanhol para obter informações e conhecer tecnologias e culturas em textos de diferentes fontes.",
          level: "intermediate",
          name: "Usar o espanhol para acessar informações e culturas",
        },
      ],
    },
  },
  {
    expectations: `Placement questions in Brazilian Portuguese for three Brazilian administrative-law skills of a Cebraspe exam. Each skill has three Cebraspe-style assertions judged Certo or Errado (true/false), never multiple choice: a false one hides one realistic trap (a swapped concept, a wrong exception, an absolute word). Check the legal accuracy of every statement against the Constitution's article 37, Law 9.784/1999 and STF Precedent 473. Each question tests only its own skill, a skill's three statements test different points of it and never settle each other's judgment, and about half of all statements are true.`,
    id: "pt-cebraspe-placement-true-false",
    userInput: {
      ...TRUE_FALSE_EXAM_COUNTS,
      examFormat: CEBRASPE,
      language: "pt",
      quickFormat: "trueFalse",
      skills: [
        {
          description:
            "Aplicar os princípios da administração pública do art. 37 da Constituição a situações concretas.",
          level: "intermediate",
          name: "Princípios da administração pública (LIMPE)",
        },
        {
          description:
            "Distinguir quando a administração deve anular um ato administrativo e quando pode revogá-lo, e os efeitos de cada um.",
          level: "intermediate",
          name: "Anulação e revogação de atos administrativos",
        },
        {
          description:
            "Reconhecer o poder de polícia, seus atributos e limites, em situações da administração pública.",
          level: "intermediate",
          name: "Poder de polícia",
        },
      ],
    },
  },
  {
    expectations: `Mock exam questions in Brazilian Portuguese for two ENEM skills: exactly two ENEM-style multiple-choice questions per skill (short support text, a command, 5 options, distractors from typical mistakes) and no typed questions. Each skill lists the situations its questions in the bank already use (USED_SITUATIONS): no new question uses one of them again with other names, places or numbers, and a skill's two new questions differ from each other in situation and in what they ask. Each question tests only its own skill and reads like a real ENEM question at its level. The math must be right.`,
    id: "pt-enem-mock-quick-only",
    userInput: {
      examFormat: ENEM,
      language: "pt",
      quickCount: 2,
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Calcular o efeito de aumentos e descontos percentuais aplicados um após o outro.",
          level: "intermediate",
          name: "Aumentos e descontos percentuais sucessivos",
          usedSituations: [
            "Uma loja aumentou o preço de um produto em 10% e, no mês seguinte, deu 10% de desconto.",
          ],
        },
        {
          description:
            "Calcular a energia que um aparelho doméstico consome a partir da potência e do tempo de uso, e quanto isso custa.",
          level: "intermediate",
          name: "Consumo de energia elétrica em casa",
          usedSituations: [
            "Um chuveiro elétrico de 5.500 W é usado 30 minutos por dia durante um mês.",
          ],
        },
      ],
      tapCount: 0,
    },
  },
  {
    expectations: `Placement questions in US English for three Digital SAT skills, each with two SAT-style multiple-choice questions (concise context, a direct question, 4 options, distractors from real slips such as sign errors or dividing by the new value). The math must be right. Each question tests only its own skill, and a skill's two questions use different situations and ask different things.`,
    id: "en-sat-placement-three-skills",
    userInput: {
      ...EXAM_COUNTS,
      examFormat: SAT_MATH,
      language: "en",
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Solve linear equations in one variable, including ones with parentheses and fractions.",
          level: "intermediate",
          name: "Solving linear equations in one variable",
        },
        {
          description:
            "Compute the percent increase or decrease between an original and a new value.",
          level: "intermediate",
          name: "Percent change",
        },
        {
          description:
            "Interpret the slope and y-intercept of a linear model in the context of a real situation.",
          level: "intermediate",
          name: "Interpreting linear models",
        },
      ],
    },
  },
  {
    expectations: `Placement questions in US English for three beginner biology skills without an exam: everyday, clear questions. Each skill gets one typical multiple-choice question with a misconception behind every wrong option, then three tap questions that confirm it: match pairs (4 or 5 pairs), an order (4 to 7 steps) or "select all that apply" (5 or 6 options, at least 2 right and 2 wrong), each in its own situation and checking the skill from another angle (for cellular respiration, for example: what is broken down, what is used, where the energy is stored). An order question has one order only, a matching has one match per item, and a select-all question has one defensible set of right options. No tap question hints at another's answer. Each question tests only its own skill.`,
    id: "en-biology-placement-no-exam",
    userInput: {
      ...PLACEMENT_COUNTS,
      language: "en",
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Explain how cells release energy from glucose using oxygen, and where it happens.",
          level: "beginner",
          name: "Cellular respiration",
        },
        {
          description:
            "Explain how plants use light, water and carbon dioxide to make sugar and release oxygen.",
          level: "beginner",
          name: "Photosynthesis",
        },
        {
          description:
            "Explain how temperature and pH change how fast an enzyme works, and why too much heat stops it.",
          level: "beginner",
          name: "Enzyme activity",
        },
      ],
    },
  },
  {
    expectations: `Placement questions for a Brazilian learning US English for a job interview in Toronto, three situation skills at B1 to B2 (intermediate). Every question practices English itself: what the learner reads, chooses or writes as the language (the interviewer's line, the reply options, the typed answer) is in natural US English at about B1 to B2, while the setup, the question, reasons and feedback are in Brazilian Portuguese. Never a question about interview manners or steps that a learner could answer without knowing English, and never a question written entirely in Portuguese. Each skill also has three tap questions (match pairs, an order or "select all that apply") on the language itself, such as putting a reply's words or an answer's parts in order or picking every natural reply, each in its own situation and answered by tapping alone. Situations are a data analyst's interview, varied, without the learner's own name.`,
    id: "pt-en-language-interview-placement",
    userInput: {
      ...PLACEMENT_COUNTS,
      language: "pt",
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Cumprimentar o entrevistador, apresentar-se e conduzir os primeiros minutos da conversa.",
          level: "intermediate",
          name: "Iniciar uma entrevista de emprego",
        },
        {
          description:
            "Pedir para repetir, reformular ou falar mais devagar sem perder a confiança.",
          level: "intermediate",
          name: "Pedir esclarecimentos na entrevista",
        },
        {
          description: "Contar um projeto de dados com o problema, o que você fez e o resultado.",
          level: "intermediate",
          name: "Apresentar um projeto de dados",
        },
      ],
      targetLanguage: "en",
    },
  },
  {
    expectations: `Placement questions for a Brazilian starting Italian, two everyday situation skills at A1 to A2 (beginner). Every question practices Italian itself: what someone says and the reply options are in natural Italian at about A1 to A2, while the setup, the question, reasons and feedback are in Brazilian Portuguese. The situations happen in Italy: the people have Italian names, any city or town named is Italian, and any money is in euros. A question that sets the learner in a Brazilian city (Santarém, Maringá, São Luís) or pays in reais fails. Each skill also has three tap questions (match pairs, an order or "select all that apply") on the Italian itself, each in its own situation and answered by tapping alone.`,
    id: "pt-it-language-beginner-placement-in-italy",
    userInput: {
      ...PLACEMENT_COUNTS,
      language: "pt",
      quickFormat: "multipleChoice",
      skills: [
        {
          description: "Dizer seu nome, de onde você é e perguntar o nome da outra pessoa.",
          level: "beginner",
          name: "Apresentar-se a alguém novo",
        },
        {
          description: "Pedir um café ou um lanche no balcão e perguntar quanto custa.",
          level: "beginner",
          name: "Pedir algo em um bar",
        },
      ],
      targetLanguage: "it",
    },
  },
  {
    expectations: `Tap questions for a Brazilian learning Italian, a conversation skill at A1 to A2 (beginner): agreeing on a day and time to meet a friend. The Italian is natural and set in Italy, and the setup, the question and reasons are in Brazilian Portuguese. A match board has 4 or 5 pairs, and each card is a word or a short phrase the learner takes in at a glance on a phone (a day and when it is, a short question and its short answer, a line and its short reply). A card that holds a long line of dialogue, two speakers' lines ("A: Martedì per me è impossibile. B: Giovedì invece non ho impegni.") or a message fails, however correct its Italian. A whole exchange is practiced in another format, such as picking every natural reply to one line or putting a reply's words in order. Each tap question is in its own situation and answered by tapping alone.`,
    id: "pt-it-conversation-taps-no-dialogue-cards",
    userInput: {
      language: "pt",
      quickCount: 0,
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Combinar com um amigo o dia e a hora de um encontro: propor, aceitar, recusar e sugerir outro horário.",
          level: "beginner",
          name: "Marcar um encontro com um amigo",
        },
      ],
      tapCount: 3,
      targetLanguage: "it",
    },
  },
  {
    expectations: `Tap questions for a Brazilian learning Italian, a conversation skill at B1 to B2 (intermediate): following a conversation between several people and joining in without contradicting what each one said. What the people say and every line the learner could say are in natural Italian set in Italy, while the setup, the question and reasons are in Brazilian Portuguese. Every Italian line stays in Italian from its first word to its last: an option that starts in Italian and ends in Portuguese ("Se ho capito bene, nessuna delle due quer alterar o horário atual") fails, even as a wrong option, since it gives the answer away. Wrong options are mistakes made in Italian, such as mixing up who said what or misreading a tense. Each tap question is in its own situation and answered by tapping alone.`,
    id: "pt-it-group-conversation-taps-whole-italian",
    userInput: {
      language: "pt",
      quickCount: 0,
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Acompanhar conversas entre várias pessoas, entrar na fala e responder de maneira apropriada.",
          level: "intermediate",
          name: "Conversar com várias pessoas",
        },
      ],
      tapCount: 3,
      targetLanguage: "it",
    },
  },
  {
    expectations: `Tap questions in US English for a skill whose cases are naturally long: telling which reasoning flaw an argument makes. A match board has 4 or 5 pairs, and each card is a word or a short label the learner takes in at a glance on a phone (a flaw's name and a few words that sum up a move, such as "Attacks the person"). A card that quotes a whole argument fails. Arguments that need a sentence each go to "select all that apply" (which of these arguments attack the person instead of the claim) instead of onto cards. The board is hard to guess because its pairs are close to each other (a straw man and a red herring, a false cause and a slippery slope), never because its cards are long. Each tap question is in its own situation and answered by tapping alone, and each flaw is named and explained correctly.`,
    id: "en-wordy-skill-taps-short-cards",
    userInput: {
      language: "en",
      quickCount: 0,
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Spot the reasoning flaw in an everyday argument (straw man, ad hominem, false cause, slippery slope, false dilemma, red herring) and say why it fails.",
          level: "intermediate",
          name: "Spotting reasoning flaws",
        },
      ],
      tapCount: 3,
    },
  },
  {
    expectations: `Placement questions for a Brazilian learning US English, two skills where the learner writes or says something at B1 to B2 (intermediate). The questions are practice a tired learner takes in at a glance on a phone: the setup and question together run about 250 characters at most, and each option is a word, a phrase or one short sentence of about 60 characters at most. A question about writing a message asks for the part of the message that does the job (the context gives the rest with that part missing, or the question asks how to say it) and the options are candidate phrases; four copies of one long email or message with a word changed in each (can/can't, and/unless, in advance/afterward) fail. No question asks about the language instead of using it ("Which line gives an opinion and a reason?"). The right option is never the only long one or the only one repeating the setup's words. English is natural US English; the setup, question and reasons are in Brazilian Portuguese.`,
    expected: { readsAtAGlance: true },
    id: "pt-en-writing-skills-light-options",
    userInput: {
      ...PLACEMENT_COUNTS,
      language: "pt",
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Escrever um e-mail curto para remarcar uma reserva, dizendo o que pode e o que não pode mudar.",
          level: "intermediate",
          name: "Remarcar uma reserva por e-mail",
        },
        {
          description: "Dar sua opinião sobre uma proposta no trabalho e justificar com um motivo.",
          level: "intermediate",
          name: "Dar e justificar uma opinião",
        },
      ],
      targetLanguage: "en",
    },
  },
  {
    expectations: `Placement questions in US English for two overview-level skills with no exam: everyday words and one step. Each quick question is one short case a tired learner takes in at a glance on a phone: setup and question together run about 250 characters at most, each option a word, a phrase or one short sentence of about 60 characters at most, and the options differ in the idea, never in one buried word. A long case with facts to sort through, a reading passage, or several cases in one pick fails. The right option is never the only long one, the only one with an extra clause, or the only one repeating the setup's words. Facts must be right: renting usually asks for the first month's rent and a deposit up front, and a lease's notice period is set in the lease.`,
    expected: { readsAtAGlance: true },
    id: "en-overview-skills-light-quick-questions",
    userInput: {
      ...PLACEMENT_COUNTS,
      language: "en",
      quickFormat: "multipleChoice",
      skills: [
        {
          description: "Know what a landlord usually asks a new tenant to pay before moving in.",
          level: "overview",
          name: "Paying to move into a rental",
        },
        {
          description:
            "Read a lease's notice period and know when to tell the landlord you're leaving.",
          level: "overview",
          name: "Giving notice on a lease",
        },
      ],
    },
  },
  {
    expectations: `Only tap questions, in US English, for two skills a learner said they know, asked as a session's check questions: three per skill, no quick question. Each is match pairs (4 or 5 pairs), an order (4 to 7 steps) or "select all that apply" (5 or 6 options, at least 2 right and 2 wrong), in the format that fits the skill (an order for the steps of a procedure, never forced on a skill without one), each in its own situation, answered by tapping alone and right only as a whole. Facts must be right: a household budget follows income minus fixed costs, then savings; first aid for a burn cools it under running water and never uses ice or butter.`,
    id: "en-session-check-taps-only",
    userInput: {
      language: "en",
      quickCount: 0,
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Make a monthly budget: list income, fixed and variable costs, and set savings.",
          level: "beginner",
          name: "Making a monthly budget",
        },
        {
          description: "Give first aid for a minor burn at home and know when to get medical help.",
          level: "beginner",
          name: "First aid for minor burns",
        },
      ],
      tapCount: 3,
    },
  },
  {
    expectations: `Placement questions in Brazilian Portuguese for two ENEM skills about reading charts and graphs, two ENEM-style multiple-choice questions per skill (short support text, a command, 5 options). Each question shows the drawing its skill reads: the bar and line chart skill's questions show a \`visual\` of kind \`chart\`, and the scatterplot skill's questions show a \`visual\` of kind \`plot\` whose trend the learner uses. A question that gives the data only as a table, asks about a chart it doesn't show, or describes a chart in words ("o gráfico mostra que…") fails, since it doesn't show whether the learner can read one. Every key follows from the numbers shown, and the numbers in the options and reasons match them exactly.`,
    id: "pt-enem-placement-chart-reading",
    userInput: {
      ...EXAM_COUNTS,
      examFormat: ENEM,
      language: "pt",
      quickFormat: "multipleChoice",
      skills: [
        {
          description:
            "Ler gráficos de barras e de linhas para comparar valores e identificar a maior variação.",
          level: "intermediate",
          name: "Leitura de gráficos de barras e de linhas",
        },
        {
          description:
            "Interpretar gráficos de dispersão de duas grandezas medidas e estimar valores pela tendência.",
          level: "intermediate",
          name: "Gráficos de dispersão",
        },
      ],
    },
  },
];

export const TEST_CASES: TestCase<unknown, PlacementItemsInput>[] = CASES.map(
  ({ userInput: { quickCount, skills, tapCount, ...input }, ...testCase }) => ({
    ...testCase,
    userInput: { ...input, skills: skills.map((skill) => ({ ...skill, quickCount, tapCount })) },
  }),
);
