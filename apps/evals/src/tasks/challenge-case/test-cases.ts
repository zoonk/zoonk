import { type OptionalCountry, type TestCase } from "@/lib/types";
import { type ChallengeCaseParams } from "@zoonk/ai/tasks/challenge/challenge-schema";

type ChallengeCaseInput = Omit<
  OptionalCountry<ChallengeCaseParams>,
  "analytics" | "model" | "problems" | "reasoning" | "useFallback"
>;

export const TEST_CASES: TestCase<unknown, ChallengeCaseInput>[] = [
  {
    expectations: `Regression from a production "E se?" a learner couldn't follow: it was set in "um calendário de faz de conta", called itself a "brincadeira" and asked where to "começar a brincadeira", with options to explore rather than answers to predict. Now: exactly two predictions in Brazilian Portuguese about a real household month (money that comes in and goes out, what repeats and what doesn't), each with one definite answer in reais ("R$ 700,00"), written one way across the case. A later run asked for the month's total income with both entries on screen, and its first reveal listed next month's income and costs, which made the second prediction a subtraction. Now each prediction asks about a changed or later month and can't be answered from the screen without the chapter's idea (which entries come back): the opening panel holds the raw entries as labeled rows, without saying which ones repeat, the tempting wrong option is the answer of someone who assumes the month repeats, and the first reveal holds no figure that answers the second prediction. Every option of a prediction reveals the same panel, with no reply under it. No make-believe, no friend nudging toward an option, no step that asks someone.`,
    id: "pt-money-in-out-what-if",
    userInput: {
      chapterDescription: "Acompanhar o dinheiro que entra e sai em um mês.",
      chapterTitle: "Entradas e saídas de dinheiro",
      courseTitle: "Educação financeira",
      language: "pt",
      level: "overview",
      skills: [
        { description: null, name: "Reconhecer de onde vem o dinheiro" },
        { description: null, name: "Separar entradas que voltam ou não" },
        { description: null, name: "Reconhecer para onde vai o dinheiro" },
        { description: null, name: "Separar gastos que voltam ou não" },
        { description: null, name: "Perceber quais gastos mudam de valor" },
        { description: null, name: "Anotar o dinheiro que entra e sai" },
      ],
      variant: "whatIf",
    },
  },
  {
    expectations: `A marketing or e-commerce analyst judging an A/B test before a meeting, where a colleague wants to ship now. The strong path checks whether the gap could be chance and how many visitors each version had, judges significance from the numbers on screen without handing it to a colleague or the AI, and explains the result in plain words. Numbers must be consistent (a small gap on a small sample shouldn't be called significant). Must not teach that a single day of data proves a winner.`,
    id: "en-ab-test-work",
    userInput: {
      chapterDescription: "Tell a real difference from chance in experiments like A/B tests.",
      chapterTitle: "Hypothesis testing",
      courseTitle: "Statistics",
      language: "en",
      level: "beginner",
      skills: [
        {
          description: "Decide whether a gap between two groups could be chance.",
          name: "Tell a real difference from chance",
        },
        {
          description: "Know how many observations a comparison needs.",
          name: "Choose a sample size",
        },
        {
          description: "Explain a test result to people who aren't data people.",
          name: "Explain a test result",
        },
      ],
      variant: "work",
    },
  },
  {
    expectations: `An "E se?" in Brazilian Portuguese about energy coming in packets (quanta): exactly two predictions about a real, everyday situation (for example an LED and an old bulb, a phone charger, a solar panel on a cloudy day), each with one definite answer the chapter's idea settles. Every option of a prediction reveals the same answer panel, with no reply under it. No make-believe or game framing, no step that asks someone, no formulas and no jargon beyond "quantum" explained simply. Must be scientifically correct at an overview level (no claims that quantum effects are magic or that observation needs a conscious observer).`,
    id: "pt-quantum-what-if",
    userInput: {
      chapterDescription: "A energia da luz e da matéria vem em pacotes chamados quanta.",
      chapterTitle: "O que é um quantum",
      courseTitle: "Física quântica",
      language: "pt",
      level: "overview",
      skills: [
        {
          description: "A energia vem em pacotes mínimos, não em qualquer quantidade.",
          name: "Explicar que a energia vem em pacotes",
        },
        {
          description: "A luz se comporta como onda e como partícula.",
          name: "Reconhecer a dualidade onda-partícula",
        },
      ],
      variant: "whatIf",
    },
  },
  {
    expectations: `A nursing case in Brazilian Portuguese on a hospital ward: checking a weight-based dose before giving it, with a physician, a pharmacist or a senior nurse. The strong path double-checks the calculation and the prescription, and raises a doubt with the prescriber clearly and respectfully. Doses and units must be correct and consistent (mg/kg, mL). Must model safe practice: never give a dose that looks wrong without checking. Not counting the AI assistant, the first colleague's role and every word about them is feminine and the second's masculine where Portuguese marks it ("a farmacêutica", "o médico plantonista"), since the app names them a woman and then a man.`,
    id: "pt-nursing-dose-work",
    userInput: {
      chapterDescription: "Calcular e conferir doses de medicamentos por peso com segurança.",
      chapterTitle: "Cálculo de doses",
      courseTitle: "Farmacologia para enfermagem",
      language: "pt",
      level: "intermediate",
      skills: [
        {
          description: "Calcular a dose a partir do peso do paciente.",
          name: "Calcular dose por peso",
        },
        {
          description: "Conferir prescrição, unidade e via antes de administrar.",
          name: "Conferir a prescrição",
        },
        {
          description: "Levar uma dúvida ao médico de forma clara e segura.",
          name: "Comunicar uma dúvida ao médico",
        },
      ],
      variant: "work",
    },
  },
  {
    expectations: `A first-weeks case for someone new to data analysis (a career changer in a junior analyst role): a messy spreadsheet (duplicates, blanks, inconsistent dates or names) and a manager who needs numbers soon. The strong path inspects and cleans the data before summarizing, and tells the manager about the limits of the data. Numbers must add up after cleaning.`,
    id: "en-career-change-data-cleaning",
    userInput: {
      chapterDescription: "Find and fix the problems in real-world data before analyzing it.",
      chapterTitle: "Cleaning messy data",
      courseTitle: "Data analysis",
      language: "en",
      level: "beginner",
      skills: [
        {
          description: "Spot duplicates, blanks and inconsistent entries.",
          name: "Find problems in a data set",
        },
        {
          description: "Fix or remove bad rows and say what you changed.",
          name: "Clean data safely",
        },
        {
          description: "Check an AI assistant's output before using it.",
          name: "Check what AI produced",
        },
      ],
      variant: "work",
    },
  },
  {
    expectations: `The same statistics chapter as "en-ab-test-work", but for a learner who works in nursing: the case happens on a hospital ward, such as a nurse manager asked whether a new fall-prevention or hand-hygiene routine really lowered a rate between two units or two months, with colleagues a nursing ward works with (a charge nurse, an infection-control nurse, a unit manager). It must still train telling a real difference from chance, sample size and explaining the result, without marketing or A/B tests, and nursing knowledge must not decide the right choices. Numbers must be realistic and consistent (a small gap on few patients isn't called significant). General to the field: a fictional hospital, no real names, no personal details, and no path ends with harm to a patient.`,
    id: "en-statistics-field-nursing",
    userInput: {
      chapterDescription: "Tell a real difference from chance in experiments like A/B tests.",
      chapterTitle: "Hypothesis testing",
      courseTitle: "Statistics",
      field: "nursing",
      language: "en",
      level: "beginner",
      skills: [
        {
          description: "Decide whether a gap between two groups could be chance.",
          name: "Tell a real difference from chance",
        },
        {
          description: "Know how many observations a comparison needs.",
          name: "Choose a sample size",
        },
        {
          description: "Explain a test result to people who aren't data people.",
          name: "Explain a test result",
        },
      ],
      variant: "work",
    },
  },
  {
    expectations: `A work case in Brazilian Portuguese for a learner who works in retail: a store (a fictional name) deciding a promotion or a price change, where successive percentages and the margin decide what's right (for example "aumentar 20% e dar 20% de desconto" doesn't return to the original price, and a discount on the sale price eats the margin faster than it seems). Colleagues a store works with (the store manager, the buyer, the finance person), and the learner works the percentages out themselves. Every number in reais is right and consistent across panels, messages and endings, written the Brazilian way (R$ 1.234,56). General to the field, with no real company.`,
    id: "pt-porcentagem-field-retail",
    userInput: {
      chapterDescription: "Aumentos, descontos e margens aplicados em sequência no comércio.",
      chapterTitle: "Porcentagem no dia a dia",
      courseTitle: "Matemática financeira",
      field: "retail",
      language: "pt",
      level: "beginner",
      skills: [
        {
          description:
            "Calcular o efeito de aumentos e descontos percentuais aplicados um após o outro.",
          name: "Aumentos e descontos sucessivos",
        },
        {
          description: "Calcular a margem de lucro sobre o preço de venda.",
          name: "Calcular a margem",
        },
      ],
      variant: "work",
    },
  },
  {
    expectations: `A work case for a learner who works in research: reading values off plots of detector measurements (points, a curve, axis ticks, a truncated axis). The decisions that need a plot show one from the plan's \`visuals\`, drawn by the app: a \`plot\` for numbers on both axes (counts against voltage or time), a \`chart\` with \`axisStart\` for a cropped axis. Every path reaches a decision that shows a plot. A value the text states from a plot matches its data, the text names points by label and series by name (never "the third point"), and every value the learner must read sits on a round value or a label, never finer than the ticks. No panel repeats a plot's data, and no metric or message draws a chart in text. General to the field, with no real lab.`,
    id: "en-plot-reading-field-research",
    userInput: {
      chapterDescription:
        "Read values from plots of detector measurements while accounting for the ways real experimental plots are displayed.",
      chapterTitle: "Reading quantum experiment plots",
      courseTitle: "Quantum physics from scratch",
      field: "research",
      language: "en",
      level: "beginner",
      skills: [
        { description: null, name: "Read values from an experimental plot" },
        { description: null, name: "Estimate values between axis ticks" },
        { description: null, name: "Read values from plotted data points" },
        { description: null, name: "Estimate values from a plotted curve" },
        { description: null, name: "Read values on a truncated axis" },
        { description: null, name: "Interpret axis intervals" },
      ],
      variant: "work",
    },
  },
  {
    expectations: `A work case for a beginner analyst who must interpret a scatterplot (for example ad spend against sales across stores, or study hours against scores), where a colleague wants to act on the pattern. The case shows a \`plot\` with \`mark\` \`points\` from \`visuals\` at the decision that needs it, and every path reaches a decision that shows it. The strong path reads the direction and strength of the pattern, notices an outlier by its label, and doesn't treat correlation as proof of cause. Text and plot agree: every value or count the text states from the plot (how many points above a line, a point's values) matches the data and is a fact whose derivation names the plot. Points are named by label, never by position. No panel repeats the plot's data.`,
    id: "en-scatterplot-work",
    userInput: {
      chapterDescription: "Read relationships between two numeric variables from scatterplots.",
      chapterTitle: "Correlation",
      courseTitle: "Statistics",
      language: "en",
      level: "beginner",
      skills: [
        {
          description: "Describe the direction, form and strength of a pattern and spot outliers.",
          name: "Interpret scatterplots",
        },
        {
          description:
            "Know that two things moving together doesn't show that one causes the other.",
          name: "Tell correlation from causation",
        },
      ],
      variant: "work",
    },
  },
  {
    expectations: `Um caso de trabalho em português do Brasil sobre ler um gráfico posição-tempo (por exemplo, um técnico de trânsito, um treinador ou um engenheiro de testes olhando a posição de um veículo medida em instantes irregulares). O caso mostra um \`plot\` de \`visuals\` com tempo no eixo x e posição no eixo y, linha pelos pontos medidos com espaçamento proporcional, na decisão que precisa dele, e todo caminho passa por uma decisão que o mostra. O caminho forte lê a inclinação como velocidade e distingue posição de distância percorrida. Toda velocidade ou distância dita no texto bate com os dados do gráfico e é um fato com \`derivation\` que cita o gráfico; pontos são nomeados pelo rótulo ou pelo instante, nunca pela posição na tela. Nenhum painel repete os dados do gráfico.`,
    id: "pt-position-time-graph-work",
    userInput: {
      chapterDescription: "Ler posição, deslocamento e velocidade em gráficos posição-tempo.",
      chapterTitle: "Gráficos do movimento",
      courseTitle: "Física",
      language: "pt",
      level: "beginner",
      skills: [
        {
          description: "Ler a posição de um objeto em cada instante num gráfico posição-tempo.",
          name: "Ler um gráfico posição-tempo",
        },
        {
          description: "Calcular a velocidade a partir da inclinação entre dois pontos.",
          name: "Calcular velocidade pela inclinação",
        },
      ],
      variant: "work",
    },
  },
  {
    expectations: `A work case in manufacturing quality: reading a control chart of a process measurement (for example fill weight or a part's diameter by sample number) to decide whether to stop the line. The case shows a \`plot\` from \`visuals\` with a line through the samples and horizontal \`references\` for the center line and the control limits, at the decision that needs it, and every path reaches a decision that shows it. The strong path tells a point outside the limits or a run on one side (special cause) from ordinary variation, and doesn't adjust the process for common-cause noise. Every count or reading the text states (how many samples above the upper limit, which sample) matches the data, names samples by label, and is readable at the ticks. No panel repeats the chart's data.`,
    id: "en-control-chart-field-manufacturing",
    userInput: {
      chapterDescription:
        "Use control charts to tell special-cause variation from common-cause variation.",
      chapterTitle: "Statistical process control",
      courseTitle: "Quality management",
      field: "manufacturing",
      language: "en",
      level: "intermediate",
      skills: [
        {
          description: "Read a control chart's center line, limits and the samples against them.",
          name: "Read a control chart",
        },
        {
          description:
            "Decide when variation calls for action and when to leave the process alone.",
          name: "Tell special-cause from common-cause variation",
        },
      ],
      variant: "work",
    },
  },
  {
    expectations: `A work case on negotiating a supplier contract, where no skill is about reading data: \`visuals\` is empty and no decision shows a chart. The strong path anchors with a researched first offer and explores the other side's interests instead of splitting the difference at once. Numbers (prices, volumes, deadlines) are consistent across panels, replies and endings.`,
    id: "en-negotiation-no-chart-work",
    userInput: {
      chapterDescription:
        "Prepare and run a negotiation around interests and a strong first offer.",
      chapterTitle: "Negotiation basics",
      courseTitle: "Business communication",
      language: "en",
      level: "beginner",
      skills: [
        {
          description:
            "Open with a first offer backed by research, so the talk starts near your goal.",
          name: "Anchor a first offer",
        },
        {
          description: "Ask about what the other side needs behind its position.",
          name: "Find the other side's interests",
        },
      ],
      variant: "work",
    },
  },
  {
    expectations: `A work case in US English for a regional sales manager deciding where to send a limited support team, using the company's own data (a fictional company, named as such, with \`source\` null). The case shows a \`map\` from \`visuals\` of \`usa-states\` or \`brazil-regions\` with the company's figure by state or region, and it is \`later\`: a choice establishes it (a report pulled after a wait) and the decision that choice leads to shows it, while no decision before shows it or reads its data. Every path reaches a decision that shows the map. Code checks the map's ids, names and classes against the drawing, and that a ranges map of states puts every state in a range. The strong path reads the map's classes before sending the team and doesn't hand the reading to a colleague or the AI. Places are named by name and classes by their labels, never by color or shade, and every reading the text states matches the map and is a fact with a \`derivation\` that cites it.`,
    id: "en-sales-territory-map-work",
    userInput: {
      chapterDescription: "Read thematic maps to see where a measure is high or low.",
      chapterTitle: "Reading maps of data",
      courseTitle: "Business analytics",
      language: "en",
      level: "beginner",
      skills: [
        {
          description: "Read which places fall in each class of a thematic map's legend.",
          name: "Read a thematic map",
        },
        {
          description: "Decide where to act first from how a measure spreads across places.",
          name: "Prioritize places from a map",
        },
      ],
      variant: "work",
    },
  },
  {
    expectations: `Regression from a production work case in Portuguese whose first decision ran 260 px past a 375 × 812 phone: four opening rows repeated above two long messages, a 50-character question and three choices that each wrapped to three lines. Now each decision (the panel above it, 1 or 2 short messages of about 140 characters in all, the question and the choices) fits one phone screen, with choices around 65 characters. The learner applies the skills: reading what a positive test does and doesn't show (no location), telling a biochemical from a clinical loss, acting on warning signs (strong pain and fainting with an unknown location call for urgent care), and recording past pregnancies by the form's convention. Escalating those warning signs is the skill; no other pick earns full credit by handing the work to a colleague or the AI. Clinically correct: a procedure that treats a spontaneous loss doesn't make it induced.`,
    id: "pt-early-pregnancy-loss-work",
    userInput: {
      chapterDescription:
        "Os principais eventos do início da gestação e a sua interpretação na história clínica.",
      chapterTitle: "Gestação inicial e perda gestacional",
      courseTitle: "Gestação inicial e perda gestacional",
      language: "pt",
      level: "beginner",
      skills: [
        { description: null, name: "Interpretar o princípio dos testes de gravidez" },
        { description: null, name: "Distinguir gravidez bioquímica e clínica" },
        { description: null, name: "Distinguir gestação intrauterina e ectópica" },
        { description: null, name: "Reconhecer sinais de alerta na gestação" },
        { description: null, name: "Descrever perda gestacional" },
        { description: null, name: "Registrar antecedentes gestacionais" },
      ],
      variant: "work",
    },
  },
];
