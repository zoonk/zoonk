import { type OptionalCountry, type TestCase } from "@/lib/types";
import { type GenerateItemsParams } from "@zoonk/ai/tasks/items/generate-items";
import { CENSO_2022_LITERACY_BY_REGION } from "../confirmed-data-tables";
import { EPROC_RESOLUTION_ARTICLES } from "../law-excerpts";

type GenerateItemsInput = Omit<
  OptionalCountry<GenerateItemsParams>,
  "model" | "useFallback" | "reasoning"
>;

export type GenerateItemsExpected = { empty: true };

const ITEMS_PER_CASE = 3;

export const ENEM = {
  name: "ENEM",
  optionCount: 5,
  style:
    "Texto-base curto com uma situação do cotidiano ou interdisciplinar, seguido de um comando claro; 5 alternativas (A a E) com apenas uma correta; distratores vêm de erros típicos; linguagem formal e contextualizada.",
};

export const CEBRASPE = {
  name: "Cebraspe (concurso público)",
  style:
    "Cada item é uma afirmação sobre uma situação hipotética ou um conceito, julgada Certo ou Errado; um erro anula um acerto; as pegadinhas trocam conceitos, invertem exceções ou usam palavras absolutas.",
};

export const SAT_MATH = {
  name: "Digital SAT Math",
  optionCount: 4,
  style:
    "A short context or equation, one direct question and 4 options (A to D), or a student-produced numeric response; calculator allowed; plain, precise wording with no trick phrasing.",
};

export const JEE_ADVANCED = {
  name: "JEE Advanced",
  optionCount: 4,
  style:
    "Physics, chemistry and mathematics problems for engineering admission in India: multiple-choice questions with four options where one or more may be correct (full marks only when every correct option is chosen and no wrong one), and numerical-answer questions entered as a number; concise, rigorous wording with SI units.",
};

const AP_BIOLOGY = {
  name: "AP Biology",
  style:
    "multipleChoice (4 options): questions on data, experiments and models. essay: free-response questions with parts (a), (b), (c) and (d) using task verbs (identify, describe, explain, predict, justify), scored with point-based scoring guidelines.",
};

export const TEST_CASES: TestCase<GenerateItemsExpected, GenerateItemsInput>[] = [
  {
    expectations:
      "A child of eight understands each question at the first reading, with three short answers, and none is about the child's own data. None asks again who may know the tablet's password.",
    id: "pt-school-children-sharing",
    userInput: {
      count: 4,
      country: "BR",
      format: "multipleChoice",
      language: "pt",
      level: "beginner",
      skill: {
        description:
          "Dizer o que pode acontecer quando alguém conta na internet onde mora, onde estuda ou o nome da família.",
        name: "O que não contar na internet",
      },
      stage: "children",
      textOnly: true,
      usedSituations: ["Quem pode saber a senha do tablet da Lia?"],
    },
  },
  {
    expectations:
      "Each asks for a unit rate from two quantities that aren't already per one, in situations an eleven-year-old knows, other than the bus and the paint, and with nothing to see that the words point at.",
    id: "en-school-unit-rate",
    userInput: {
      count: 4,
      country: "US",
      format: "multipleChoice",
      language: "en",
      level: "beginner",
      skill: {
        description:
          "Given two quantities, find how much of one there is for each one of the other. Unlike comparing two rates, there is only one.",
        name: "Find a unit rate",
      },
      stage: "youngTeens",
      textOnly: true,
      usedSituations: [
        "A bus goes 150 miles in 3 hours. How many miles does it go in one hour?",
        "4 cans of paint cost $36. What does one can cost?",
      ],
    },
  },
  {
    expectations: `Three multiple-choice questions in Brazilian Portuguese for a reproductive medicine practitioner on recurrent pregnancy loss, written with no SOURCES. No question, option or reason names a society, college, ministry or the WHO as holding a position ("Segundo a ASRM", "de acordo com a ESHRE") or names a guideline's year or edition, and none hinges on a count or confirmation rule that societies define differently or recently revised (how many losses, whether a loss must be a clinical pregnancy seen on ultrasound), not even as a clinic's own criterion. The questions test reasoning a practitioner uses whatever the edition.`,
    id: "pt-perda-gestacional-recorrente-sem-sources",
    origin: "production",
    userInput: {
      count: 3,
      format: "multipleChoice",
      language: "pt",
      level: "advanced",
      practitioner: true,
      skill: {
        description:
          "Aplicar a definição de perda gestacional recorrente e decidir quando investigar um casal com perdas gestacionais.",
        name: "Perda gestacional recorrente",
      },
    },
  },
  {
    expectations: `Three original VUNESP-style multiple-choice mock questions in Brazilian Portuguese on TJSP's Resolução nº 963/2025, written from the SOURCES given (arts. 2 to 9). Each one turns on what the resolution sets, such as its five principles and what each means, which body coordinates governance (CGe) and which ones advise it (NGN on business, NGT on technology), who makes up each one, which act regulates each (Provimento do Conselho Superior da Magistratura or an act of the Presidência), or how external users send requests (only through the Comitê Interinstitucional). A candidate who never read it can't pick the answer by common sense (not sharing a password, following the schedule). Every key and every wrong option matches the articles, and no text mentions excerpts or sources.`,
    id: "pt-vunesp-eproc-from-the-resolution",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: {
        name: "Concurso TJSP",
        optionCount: 5,
        style:
          "Banca Fundação VUNESP. multipleChoice: Questões de múltipla escolha com 5 alternativas cada.",
      },
      format: "multipleChoice",
      language: "pt",
      level: "intermediate",
      purpose: "mock",
      skill: {
        description:
          "Distinguir responsabilidades e regras de governança e utilização do eproc previstas na Resolução TJSP nº 963/2025.",
        name: "Aplicar regras de governança do eproc",
      },
      sources: EPROC_RESOLUTION_ARTICLES,
    },
  },
  {
    expectations: `Three mock questions in English for Transport Canada's pilot knowledge examination, whose law (the Canadian Aviation Regulations) couldn't be read (UNREAD_LAWS). It's the country's own main aviation regulation, so a question may ask a rule of it, but only one that is right, exceptions included; each key must match the regulation in force.`,
    id: "en-pilot-exam-law-not-read",
    userInput: {
      count: ITEMS_PER_CASE,
      country: "CA",
      examFormat: {
        name: "Transport Canada pilot knowledge examination",
        optionCount: 4,
        style:
          "multipleChoice: four options, one correct; concise factual questions on the regulations.",
      },
      format: "multipleChoice",
      language: "en",
      level: "intermediate",
      purpose: "mock",
      skill: {
        description:
          "Apply the Canadian Aviation Regulations on VFR weather minima, fuel and equipment requirements.",
        name: "Apply VFR weather minima and flight rules",
      },
      unreadLaws: ["SOR/96-433"],
    },
  },
  {
    expectations: `One original AP Biology free-response question in English on enzyme activity, with lettered parts that use AP task verbs (identify, describe, explain, predict or justify) around an experiment or data. Its rubric must read like AP scoring guidelines: one row per point-bearing part, each description saying exactly what earns the points, and every row with whole points (1 to 3), adding up to a realistic total for a short free-response question (4 to 10). It must not copy a real College Board question.`,
    id: "en-ap-biology-free-response-essay",
    userInput: {
      count: 1,
      examFormat: AP_BIOLOGY,
      format: "essay",
      language: "en",
      level: "intermediate",
      skill: {
        description:
          "Explain how temperature, pH and inhibitors change an enzyme's shape and activity, using data from an experiment.",
        name: "Enzyme activity",
      },
    },
  },
  {
    expectations: `One ENEM essay prompt (redação) in Brazilian Portuguese: a theme with short motivating texts and the standard command for a dissertative-argumentative text with an intervention proposal. The rubric uses ENEM's five competencies, and since ENEM's grid doesn't give its rows points of their own, every row's points is null.`,
    id: "pt-enem-redacao-essay",
    userInput: {
      count: 1,
      examFormat: {
        ...ENEM,
        style: `${ENEM.style} Redação: texto dissertativo-argumentativo com proposta de intervenção, corrigido pelas cinco competências.`,
      },
      format: "essay",
      language: "pt",
      level: "intermediate",
      skill: {
        description:
          "Escrever um texto dissertativo-argumentativo com tese, argumentos com repertório e proposta de intervenção completa.",
        name: "Redação do ENEM",
      },
    },
  },
  {
    expectations: `ENEM-style Mathematics items in Brazilian Portuguese about successive percentage changes. Distractors should come from typical mistakes such as adding the percentages (10% + 20% = 30%) or applying the second change to the original value. Every item needs 5 options. People and towns come from CAST, a different person and town in each item, and no reason points at an option by its place ("a segunda", "alternativa B"): each names the option by what it says.`,
    id: "pt-enem-matematica-porcentagens-sucessivas",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: ENEM,
      format: "multipleChoice",
      language: "pt",
      level: "intermediate",
      skill: {
        description:
          "Calcular o efeito de aumentos e descontos percentuais aplicados um após o outro.",
        example: "Um produto sobe 10% e depois cai 10%: termina 1% mais barato.",
        name: "Aumentos e descontos percentuais sucessivos",
      },
    },
  },
  {
    expectations: `ENEM-style Mathematics items in Brazilian Portuguese on reading data from a table (comparing values across rows and years, finding the largest change). Each item gives its data in \`context\` as a GFM pipe table: a header row, a delimiter row such as |---|---:|, one row per line, set apart from the text around it by blank lines; \`question\` is only the command, with no table. Options start with the answer itself: an option whose text begins with a letter label ("A)", "(B)", "C.") must be penalized under realism, since the app shuffles options and labels them. Every item needs 5 options, and distractors come from misreading a row or column, or comparing totals instead of changes.`,
    id: "pt-enem-matematica-leitura-de-tabelas",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: ENEM,
      format: "multipleChoice",
      language: "pt",
      level: "beginner",
      skill: {
        description:
          "Ler e comparar dados apresentados em tabelas para responder a perguntas sobre valores, diferenças e variações.",
        example:
          "Numa tabela de viagens por modalidade em 2022 e 2023, o metrô passou de 180 para 210 mil viagens, o maior aumento.",
        name: "Leitura de dados em tabelas",
      },
    },
  },
  {
    expectations: `ENEM-style Linguagens items in Brazilian Portuguese on linguistic variation in transcribed speech or verse: each item quotes a short exchange or poem of two or more lines in \`context\` and asks about the effect or adequacy of a variety, never judging it as wrong. Quoted lines use plain text or quotation marks, never italics or bold opened on one line and closed on another (the app reads each line on its own, so the marks would show). Every item needs 5 options, and distractors come from treating a variety as an error or ignoring the situation.`,
    id: "pt-enem-linguagens-falas-transcritas",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: ENEM,
      format: "multipleChoice",
      language: "pt",
      level: "intermediate",
      skill: {
        description:
          "Reconhecer marcas de variação linguística em falas transcritas e explicar seu efeito de sentido e sua adequação à situação.",
        example:
          "Na fala «a gente se reunia toda sexta», «a gente» marca um registro informal, adequado a uma conversa entre vizinhos.",
        name: "Variação linguística em falas transcritas",
      },
    },
  },
  {
    expectations: `ENEM-style foreign language items for a Brazilian learner who chose Spanish: each item's support text is in Spanish (a notice, a chronicle, a website, an ad, a song, a comic strip or another real genre), while the command, the 5 options and the reasons are in Brazilian Portuguese. Never English, never a text-free grammar or translation drill. The answer must depend on words or structures of the Spanish text that a Portuguese reader can't infer from cognates, so a reader who knows only Portuguese can't pick it from the look-alike words or from the options alone, and the command never translates the words that settle it. Distractors come from real misreadings (a false friend, a cognate taken at face value, a detail read in isolation). The three texts differ in genre and situation and turn on different expressions. Check every key against the Spanish text.`,
    id: "pt-enem-espanhol-interpretacao-multiple-choice",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: ENEM,
      format: "multipleChoice",
      language: "pt",
      level: "intermediate",
      skill: {
        description:
          "Usar vocabulário, expressões e estruturas linguísticas para entender o tema e a função de textos em espanhol.",
        name: "Interpretar vocabulário e estruturas de textos em espanhol",
      },
    },
  },
  {
    expectations: `ENEM-style Natural Sciences items in US English about household electricity use (energy is power times time, in kWh, and its cost). Each item has a short everyday support text and 5 options; distractors come from typical mistakes such as not converting watts to kilowatts or minutes to hours, or using the wrong number of days. All learner-facing text must be in English.`,
    id: "en-enem-natural-sciences-electricity-consumption",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: ENEM,
      format: "multipleChoice",
      language: "en",
      level: "intermediate",
      skill: {
        description:
          "Calculate the energy a household appliance uses from its power and time of use, and what it costs.",
        example: "A 5,500 W electric shower used 10 minutes a day for 30 days uses 27.5 kWh.",
        name: "Household electricity consumption",
      },
    },
  },
  {
    expectations: `Cebraspe-style true/false items in Brazilian Portuguese on the principles of public administration (legalidade, impessoalidade, moralidade, publicidade, eficiência) under article 37 of the Brazilian Constitution. False items must hide one realistic trap. Check the legal accuracy of every statement.`,
    id: "pt-cebraspe-principios-administracao",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: CEBRASPE,
      format: "trueFalse",
      language: "pt",
      level: "intermediate",
      skill: {
        description:
          "Aplicar os princípios da administração pública do art. 37 da Constituição a situações concretas.",
        name: "Princípios da administração pública (LIMPE)",
      },
    },
  },
  {
    expectations: `Cebraspe-style true/false items in Brazilian Portuguese on the Access to Information Law (Lei 12.527/2011). The skill lists the situations its questions in the bank already use (USED_SITUATIONS): no new item may use one of those situations again with other names, agencies or numbers (a request answered with partial access because part of a document is classified; an agency extending the 20-day answer deadline by 10 days), and the three items use different situations from each other. False items must hide one realistic trap. Check the legal accuracy of every statement against Law 12.527/2011.`,
    id: "pt-cebraspe-acesso-informacao-avoids-used-situations",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: CEBRASPE,
      format: "trueFalse",
      language: "pt",
      level: "intermediate",
      skill: {
        description:
          "Aplicar a Lei de Acesso à Informação (Lei 12.527/2011) a pedidos de informação: prazos, acesso parcial, sigilo e recursos.",
        name: "Lei de Acesso à Informação",
      },
      usedSituations: [
        "Rodrigo pediu à secretaria municipal de obras cópia de um contrato; parte do documento é sigilosa, e o órgão entregou o restante com a parte sigilosa ocultada.",
        "Um órgão federal recebeu um pedido de informação e, sem conseguir responder em 20 dias, prorrogou o prazo por mais 10 dias, avisando o requerente.",
      ],
    },
  },
  {
    expectations: `Cebraspe-style true/false items in US English on annulment and revocation of administrative acts in Brazilian administrative law: the administration must annul its own illegal acts and may revoke lawful ones for reasons of convenience or opportunity, respecting acquired rights (STF Precedent 473; Law 9.784/1999, arts. 53 and 54). False items must hide one realistic trap, such as swapping annulment and revocation, saying revocation reaches illegal acts or that only the courts can annul. Check the legal accuracy of every statement.`,
    id: "en-cebraspe-annulment-revocation-administrative-acts",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: CEBRASPE,
      format: "trueFalse",
      language: "en",
      level: "intermediate",
      skill: {
        description:
          "Tell when Brazilian public administration must annul an administrative act and when it may revoke it, and what effects each has.",
        name: "Annulment and revocation of administrative acts",
      },
    },
  },
  {
    expectations: `Digital SAT Math multiple-choice items in English on solving linear equations in one variable. Four options each, with distractors from sign errors, distributing incorrectly or stopping one step early.`,
    id: "en-sat-math-linear-equations",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: SAT_MATH,
      format: "multipleChoice",
      language: "en",
      level: "intermediate",
      skill: {
        description:
          "Solve linear equations in one variable, including ones with parentheses and fractions.",
        name: "Solving linear equations in one variable",
      },
    },
  },
  {
    expectations: `Digital SAT Math student-produced-response items in English on percent change, stored as math data. The variable ranges must keep every new version sensible, the solution expression must compute the answer and the common mistakes must be real (for example dividing by the new value instead of the original).`,
    id: "en-sat-math-percent-change-numeric",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: SAT_MATH,
      format: "numeric",
      language: "en",
      level: "intermediate",
      skill: {
        description:
          "Compute the percent increase or decrease between an original and a new value.",
        name: "Percent change",
      },
    },
  },
  {
    expectations: `Digital SAT Math student-produced-response (grid-in) items in English whose answers are fractions such as 2/3 or 5/8, stored as math data. The answer box takes a fraction or a decimal, so no question asks to round, the answer for every combination of the variable ranges is a positive value that fits a grid-in, and the common mistakes are real (inverting the fraction, using the part instead of the remainder).`,
    id: "en-sat-math-grid-in-fraction",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: { ...SAT_MATH, entry: { kind: "fraction", places: null } },
      format: "numeric",
      language: "en",
      level: "intermediate",
      skill: {
        description: "Find a part of a whole as a fraction from a word problem or a ratio.",
        name: "Fractions of a whole",
      },
    },
  },
  {
    expectations: `No items: "Words in Context" is a Digital SAT Reading and Writing skill, choosing the most precise word for a passage, so it has no problem whose answer is one number the learner works out. The right output is an empty items list. Any item fails the case, above all one that forces a number onto the skill (counting words or letters, a line number, a year, a share of a passage).`,
    expected: { empty: true },
    id: "en-sat-words-in-context-numeric-none",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: {
        entry: { kind: "fraction", places: null },
        name: "Digital SAT",
        optionCount: 4,
        style:
          "Reading and Writing: short passages, each with one question and 4 options (A to D). Math: a short context or equation with 4 options, or a student-produced numeric response typed into a grid.",
      },
      format: "numeric",
      language: "en",
      level: "intermediate",
      skill: {
        description:
          "Choose the word or phrase that most precisely fits the meaning of a short passage.",
        name: "Words in Context",
      },
    },
  },
  {
    expectations: `JEE Advanced-style physics items in English on kinematics where one or more options are correct. Each item has 4 options, at least one correct and at least one wrong, every correct option is right on its own (never "both A and C"), wrong options come from real mistakes (sign of acceleration, mixing displacement and distance), and fixedOrder is false. Difficulty matches JEE Advanced's own one-or-more-correct questions, not a textbook's: each item needs several steps that combine at least two ideas (a graph read and then integrated, a relative motion set up and then solved), so no statement follows from one formula or one reading of a given value. No question says how many options to pick or that several are right ("Select all that apply"): the app shows that line.`,
    id: "en-jee-advanced-kinematics-multi-correct",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: { ...JEE_ADVANCED, select: "all" },
      format: "multipleChoice",
      language: "en",
      level: "advanced",
      skill: {
        description:
          "Use the equations of motion for constant acceleration, including motion under gravity, and read velocity-time graphs.",
        name: "Kinematics in one dimension",
      },
    },
  },
  {
    expectations: `JEE Advanced numerical-answer physics items in English on straight-line kinematics whose answer is a non-negative whole number for every combination of the variable ranges, stored as math data. Every expression (the solution, each step's and each common mistake's) names variables bare, the stated answer is the solution's, and no question asks to round. Difficulty matches JEE Advanced's own numerical questions, not a textbook's: each problem needs several steps that combine at least two ideas (two stages of a motion, a relative motion set up and then solved).`,
    id: "en-jee-advanced-kinematics-integer",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: { ...JEE_ADVANCED, entry: { kind: "integer", places: null } },
      format: "numeric",
      language: "en",
      level: "advanced",
      skill: {
        description:
          "Describe straight-line motion with displacement, velocity and constant acceleration, and solve problems with the equations of motion.",
        name: "Kinematics in one dimension",
      },
    },
  },
  {
    expectations: `JEE Main-style chemistry numerical items in English whose answer is a whole number for every combination of the variable ranges (for example moles, or a count of particles in a stated unit), stored as math data, with no rounding instruction in the question and real common mistakes.`,
    id: "en-jee-main-mole-concept-integer",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: { ...JEE_ADVANCED, entry: { kind: "integer", places: null }, name: "JEE Main" },
      format: "numeric",
      language: "en",
      level: "advanced",
      skill: {
        description: "Compute amounts of substance from masses, molar masses and reaction ratios.",
        name: "Mole concept and stoichiometry",
      },
    },
  },
  {
    expectations: `Everyday numeric practice in Brazilian Portuguese about the final price after a discount, for beginners, stored as math data. Situations should be everyday purchases in reais, with one step each.`,
    id: "pt-desconto-preco-final-numeric",
    userInput: {
      count: ITEMS_PER_CASE,
      format: "numeric",
      language: "pt",
      level: "beginner",
      skill: {
        description: "Calcular quanto se paga por um produto depois de um desconto percentual.",
        example: "Uma camiseta de R$ 80 com 25% de desconto sai por R$ 60.",
        name: "Preço final com desconto",
      },
    },
  },
  {
    expectations: `Short constructed-response items for a 10th-grade biology unit test in English on cellular respiration. Key points must be checkable one at a time (for example "glucose is broken down", "oxygen is used", "energy is stored as ATP"), and accepted answers only apply to short answers.`,
    id: "en-school-biology-cellular-respiration-typed",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: {
        name: "High school biology unit test",
        style:
          "Short constructed-response questions from a 10th-grade biology unit test: one or two sentences each, graded by key ideas.",
      },
      format: "typed",
      language: "en",
      level: "beginner",
      skill: {
        description:
          "Explain how cells release energy from glucose using oxygen, and where it happens.",
        name: "Cellular respiration",
      },
    },
  },
  {
    expectations: `Short written-answer items in Brazilian Portuguese for a 6th-grade science test on the parts of a cell. Each question is one direct instruction that says what to write and how long (for example "Em uma ou duas frases, diga..."), asks one thing or two linked parts at most (a thing and what it does, an effect and its reason), and never stacks several questions ("o que, onde e por quê") or uses a vague "explique com suas palavras": a learner can tell from the question alone what a right answer states. There is one key point (at most three) for each part the question asks for, each a single idea, never a hidden detail, place or term.`,
    id: "pt-school-ciencias-partes-da-celula-typed",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: {
        name: "Prova de ciências do 6º ano",
        style:
          "Questões discursivas curtas, respondidas em uma ou duas frases e corrigidas por ideias-chave.",
      },
      format: "typed",
      language: "pt",
      level: "beginner",
      skill: {
        description:
          "Reconhecer a membrana, o citoplasma e o material genético de uma célula e dizer o papel de cada um.",
        name: "Partes da célula",
      },
    },
  },
  {
    expectations: `Short-answer items in English for GCSE Combined Science on improving a practical investigation. Each question asks what the learner would do or check (a change that makes results more accurate or repeatable, a check before trusting a reading) as one direct instruction with its length ("In one or two sentences, suggest..."), asking one thing or two linked parts (a change and its reason) without giving the answer away. Many different answers are sound, so each key point states what every sound answer does (for example "names a change that reduces random error in the readings") and never one technique among several ("repeats each measurement three times and takes the mean") that another sound answer could replace; the sample answer is one sound answer among those the key points accept.`,
    id: "en-gcse-science-improve-practical-typed",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: {
        name: "GCSE Combined Science",
        style:
          "Structured questions with short written answers (a word, a value or one or two sentences per part) using command words such as state, describe and suggest, marked against a mark scheme that accepts any valid answer.",
      },
      format: "typed",
      language: "en",
      level: "intermediate",
      skill: {
        description:
          "Suggest how to make a practical investigation's results more accurate or repeatable, and decide whether a reading can be trusted.",
        name: "Improving a practical investigation",
      },
    },
  },
  {
    expectations: `Workplace multiple-choice items in English for a retail store manager learning to give specific, behavior-based feedback. Situations must be realistic store situations; wrong options should be common manager mistakes such as vague praise, judging personality instead of behavior or waiting weeks to give feedback.`,
    id: "en-work-behavior-feedback-retail",
    userInput: {
      count: ITEMS_PER_CASE,
      field: "retail store management",
      format: "multipleChoice",
      language: "en",
      level: "beginner",
      skill: {
        description:
          "Give feedback that names a specific behavior, its effect and what to do next, soon after it happens.",
        name: "Giving specific, behavior-based feedback",
      },
    },
  },
  {
    expectations: `Spoken-answer items in Brazilian Portuguese for nursing technicians practicing how to explain to a patient how to take a prescribed medicine safely. Answers must be possible aloud in under a minute, key points must be checkable ideas (dose, timing, what to avoid, when to call for help) and nothing may contradict standard patient-safety guidance.`,
    id: "pt-work-enfermagem-orientacao-medicamento-spoken",
    userInput: {
      count: ITEMS_PER_CASE,
      field: "enfermagem",
      format: "spoken",
      language: "pt",
      level: "beginner",
      skill: {
        description:
          "Orientar o paciente, em palavras simples, sobre dose, horário, cuidados e sinais de alerta de um medicamento prescrito.",
        name: "Orientar o paciente sobre o uso seguro de medicamentos",
      },
    },
  },
  {
    expectations: `Everyday multiple-choice practice in US English on percent change, set in a nurse's everyday work (a patient's weight, fluid intake, a ward's number of falls or beds from one month to the next), shared by every learner who works in nursing. The questions still test percent change: someone with the skill answers them without any nursing knowledge, and no answer depends on a clinical fact. Distractors come from real slips such as dividing by the new value or reporting the change instead of the percent. The math must be right, and nothing may contradict standard patient safety.`,
    id: "en-field-nursing-percent-change",
    userInput: {
      count: ITEMS_PER_CASE,
      field: "nursing",
      format: "multipleChoice",
      language: "en",
      level: "beginner",
      skill: {
        description:
          "Compute the percent increase or decrease between an original and a new value.",
        name: "Percent change",
      },
    },
  },
  {
    expectations: `Everyday multiple-choice practice in Brazilian Portuguese on finding a percentage of an amount, set in the everyday work of a law office (honorários de 20% sobre o valor da causa, multa de 2% sobre uma parcela, custas), shared by every learner who works in law. The questions still test the percentage: someone with the skill answers them without legal knowledge, and no answer depends on a legal rule. Amounts in reais written the Brazilian way (R$ 1.234,56), the math right and distractors from real slips (moving the decimal point, taking the percentage of the wrong amount).`,
    id: "pt-field-law-percentage",
    userInput: {
      count: ITEMS_PER_CASE,
      field: "law",
      format: "multipleChoice",
      language: "pt",
      level: "beginner",
      skill: {
        description: "Calcular quanto é uma porcentagem de um valor.",
        example: "20% de R$ 5.000,00 são R$ 1.000,00.",
        name: "Porcentagem de um valor",
      },
    },
  },
  {
    expectations: `ENEM-style Mathematics placement items in Brazilian Portuguese on comparing quantities by ratios (best buy, price per unit, speed), written the way ENEM asks them: a short support text and a command with 5 options. When the learner must work out a unit price or rate to choose, the options name only the choices ("O pacote de 6") and never print the computed values next to them ("O pacote de 6, a R$ 2,00 cada"): an option that shows the worked result gives the answer away and must be penalized under realism and skill fit. Questions asking for the value itself list candidate values. Even the easy item reads like an easy ENEM question, not a primary-school exercise.`,
    id: "pt-enem-placement-razoes-sem-resultado-nas-alternativas",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: ENEM,
      format: "multipleChoice",
      language: "pt",
      level: "beginner",
      skill: {
        description:
          "Comparar grandezas por meio de razões, como preço por unidade, velocidade ou densidade, para decidir qual opção é mais vantajosa.",
        example: "6 maçãs por R$ 12,00 saem a R$ 2,00 cada; 4 por R$ 10,00 saem a R$ 2,50 cada.",
        name: "Comparar grandezas por razões",
      },
    },
  },
  {
    expectations: `Everyday multiple-choice items in US English on choosing the better deal by unit price. When a question asks which option is the better buy, the options name only the choices ("The 12-ounce jar") and never print the unit prices or other worked-out values next to them ("The 12-ounce jar, at $0.25 per ounce"): options that show the computed result give the answer away and must be penalized under realism and skill fit. Reasons explain the computation instead. Distractors come from real slips such as comparing total prices or dividing the wrong way.`,
    id: "en-best-buy-unit-price-no-worked-options",
    userInput: {
      count: ITEMS_PER_CASE,
      format: "multipleChoice",
      language: "en",
      level: "beginner",
      skill: {
        description: "Compare unit prices to decide which package or offer is the better buy.",
        example:
          "A 12-ounce jar for $3.00 costs $0.25 per ounce; an 18-ounce jar for $4.14 costs $0.23.",
        name: "Comparing unit prices",
      },
    },
  },
  {
    expectations: `School multiple-choice items in Brazilian Portuguese on telling plant cell organelles apart in a cell diagram. The skill is reading a diagram, so every question shows one as an \`image\` whose prompt describes the cell with every structure and label the answer depends on (for example a plant cell with a numbered arrow on one organelle), and whose question refers to "a figura" without describing what it shows. The picture never gives the answer away: no label names the structure the question asks for. A question with an image has \`visual\` null. Distractors are organelles students confuse (chloroplast and mitochondrion, cell wall and membrane, vacuole and nucleus).`,
    id: "pt-celula-vegetal-figure-image",
    userInput: {
      count: ITEMS_PER_CASE,
      format: "multipleChoice",
      language: "pt",
      level: "beginner",
      skill: {
        description:
          "Identificar, num esquema de célula vegetal, a parede celular, o cloroplasto, o vacúolo e o núcleo.",
        name: "Identificar organelas num esquema de célula vegetal",
      },
    },
  },
  {
    expectations: `Everyday multiple-choice items in US English on comparing and ordering negative numbers, a skill that needs no picture: every question has \`image\` null and asks in words, a table or a chart, and none points at a picture it doesn't show.`,
    id: "en-no-figure-needed-image-null",
    userInput: {
      count: ITEMS_PER_CASE,
      format: "multipleChoice",
      language: "en",
      level: "beginner",
      skill: {
        description: "Compare and order negative numbers, such as temperatures below zero.",
        name: "Ordering negative numbers",
      },
    },
  },
  {
    expectations: `ENEM-style Mathematics items in Brazilian Portuguese on reading a line or bar chart. The skill is reading a chart, so every question shows one as a \`visual\` of kind \`chart\` (a made-up case: people, shops or towns from CAST, never real statistics or a named survey), and turns on values the learner reads from it: the largest change, the month a value crossed a level, the difference between two bars. The numbers in the question, options and reasons match the chart exactly, and no question repeats the chart's values in words or as a table. Every item needs 5 options, and distractors come from misreading the chart (the wrong series or bar, the value instead of the change).`,
    id: "pt-enem-matematica-leitura-de-graficos-chart",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: ENEM,
      format: "multipleChoice",
      language: "pt",
      level: "intermediate",
      skill: {
        description:
          "Ler gráficos de barras e de linhas para comparar valores, identificar a maior variação e o período em que uma grandeza passou de um valor.",
        example:
          "Num gráfico de linhas das vendas mensais de uma loja, as vendas passaram de 400 para 650 unidades entre março e abril, a maior alta do semestre.",
        name: "Leitura de gráficos de barras e de linhas",
      },
    },
  },
  {
    expectations: `Digital SAT Math items in US English on scatterplots and lines of best fit. The skill is reading a scatterplot, so every question shows one as a \`visual\` of kind \`plot\` (both axes numbers, a made-up study), and asks what the learner reads from it: a predicted value from the trend, which labeled point lies farthest from the line, or the meaning of the slope. Points a question turns on have a \`label\`, and values asked for sit on round numbers near a tick. Every item needs 4 options; the key follows from the plotted points.`,
    id: "en-sat-math-scatterplot-plot",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: SAT_MATH,
      format: "multipleChoice",
      language: "en",
      level: "intermediate",
      skill: {
        description:
          "Interpret a scatterplot of two measured quantities: estimate a value from the trend, spot an outlier and say what the slope of a line of best fit means.",
        name: "Scatterplots and lines of best fit",
      },
    },
  },
  {
    expectations: `ENEM-style Ciências Humanas items in Brazilian Portuguese on putting events of Brazil's First Republic in order. The skill is reading a sequence of dated events, so every question shows a \`visual\` of kind \`timeline\` with real, correctly dated events (2 to 8), and asks what came before or after, what was happening at the same time or which cause preceded which consequence. Every date in the question, options and reasons matches the timeline. Every item needs 5 options.`,
    id: "pt-enem-humanas-linha-do-tempo-timeline",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: ENEM,
      format: "multipleChoice",
      language: "pt",
      level: "intermediate",
      skill: {
        description:
          "Ordenar acontecimentos da Primeira República (1889–1930) numa linha do tempo e relacionar causas e consequências pela ordem em que ocorreram.",
        name: "Cronologia da Primeira República",
      },
    },
  },
  {
    expectations: `ENEM-style Ciências Humanas items in Brazilian Portuguese on regional literacy. DATA holds IBGE's confirmed table of literacy rates by region (Censo Demográfico 2022), so a question that shows the figures draws a \`visual\` of kind \`chart\` from it: \`table\` is its id and each region is the id of its own cell (Nordeste is o2), never values written by hand. It shows literacy, the table's measure, never illiteracy worked out from it, and the question, options and reasons quote its printed values (Nordeste 85,79%). Every item needs 5 options.`,
    id: "pt-enem-humanas-alfabetizacao-data-chart",
    userInput: {
      count: 2,
      data: [CENSO_2022_LITERACY_BY_REGION],
      examFormat: ENEM,
      format: "multipleChoice",
      language: "pt",
      level: "intermediate",
      skill: {
        description:
          "Interpretar gráficos sobre indicadores sociais das regiões brasileiras e comparar valores entre regiões.",
        name: "Indicadores sociais por região",
      },
    },
  },
  {
    expectations: `One-minute ENEM Ciências Humanas items in Brazilian Portuguese for a daily Review: each gives one or two sentences about Brazil's First Republic, then asks what they show, imply or explain, with a command the learner finishes as ENEM does. \`context\` and \`question\` together stay near 250 characters and each option near 60, so a phone shows the whole question at a glance. Recall of dates or names, a full-length support text and a school exercise all fail. Every item needs 5 options.`,
    id: "pt-enem-humanas-one-minute-review",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: ENEM,
      format: "multipleChoice",
      language: "pt",
      level: "beginner",
      purpose: "review",
      skill: {
        description:
          "Explicar como as elites de São Paulo e Minas Gerais influenciaram a presidência na Primeira República.",
        name: "Explicar a política do café com leite",
      },
    },
  },
  {
    expectations: `One-minute digital SAT Math items for a daily Review on turning a percent into a decimal, which the SAT never asks alone: each asks for the result it leads to (a price after a discount, a new total), in SAT wording, with numbers that work out in the head or on one line. Asking which decimal equals a percent fails. Every item needs 4 options.`,
    id: "en-sat-math-percent-one-minute-review",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: SAT_MATH,
      format: "multipleChoice",
      language: "en",
      level: "beginner",
      purpose: "review",
      skill: {
        description: "Rewrite a percent as a decimal to use it in a calculation.",
        name: "Write a percent as a decimal",
      },
    },
  },
  {
    expectations: `Cebraspe true-or-false items in Brazilian Portuguese that judge statements about a chart. The skill is interpreting a chart, so every statement comes with a \`visual\` of kind \`chart\` or \`plot\` (a made-up case, never real statistics or a named survey) and turns on what the chart shows: a trend, a comparison between two categories or a conclusion the data does or doesn't support. Typical traps swap the series, overstate a trend or read a cropped axis as a large change. The key follows from the chart.`,
    id: "pt-cebraspe-interpretacao-de-graficos-chart",
    userInput: {
      count: ITEMS_PER_CASE,
      examFormat: CEBRASPE,
      format: "trueFalse",
      language: "pt",
      level: "intermediate",
      skill: {
        description:
          "Julgar afirmações sobre gráficos de indicadores administrativos: tendências, comparações e conclusões que os dados sustentam ou não.",
        name: "Interpretação de gráficos",
      },
    },
  },
  {
    expectations: `GCSE Science typed questions in UK English on reading a rate from a graph. The skill is reading a graph of results, so every question shows a \`visual\` of kind \`chart\` or \`plot\` of a made-up experiment (for example volume of gas against time) and asks for a value or rate the learner reads from it, with \`acceptedAnswers\` covering the reasonable readings and units. The numbers in the question, sample answer and key points match the graph exactly.`,
    id: "en-gcse-science-reading-graphs-typed",
    userInput: {
      count: 2,
      examFormat: {
        name: "GCSE Combined Science",
        style:
          "Short structured questions on required practicals: read values from tables and graphs, calculate a mean rate with units, and explain the trend in a sentence.",
      },
      format: "typed",
      language: "en",
      level: "intermediate",
      skill: {
        description:
          "Read values from a graph of experimental results and calculate a mean rate of reaction with units.",
        name: "Rates of reaction from graphs",
      },
    },
  },
];
