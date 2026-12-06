// Story content for the launch videos, per locale. The video's "today" is Tue, Nov 3, 2026.
// App UI strings come from the repo catalogs; this file only holds the learner's own data
// (goals, lesson titles, module names, sample answers), written per locale.

import { type ExamAreaColorKey } from "@repo/packages/core/src/exams/exam-area-colors.ts";

export type Lang = "en" | "pt";

export const TODAY = "2026-11-03T12:00:00-03:00";

export function daysLeft(date: string | null): number | null {
  return date === null
    ? null
    : Math.round((Date.parse(`${date}T12:00:00-03:00`) - Date.parse(TODAY)) / 86_400_000);
}

export const story = {
  en: {
    career: {
      goalText: "become a data analyst in 6 months. I work in sales today",
      title: "Become a data analyst",
      badge: "B",
      date: "2027-05-03",
      daysLeft: 181,
      minutesPerDay: 60,
      coverage: 0.39,
      coverEverything: "2 hr 25 min",
      lessons: [
        ["What a data analyst does", "Thinking like an analyst"],
        ["Reading a spreadsheet", "Spreadsheets"],
        ["Sorting and filtering data", "Spreadsheets"],
        ["Your first SQL query", "SQL basics"],
        ["Averages that lie", "Statistics for analysts"],
        ["Charts that answer one question", "Data visualization with Tableau"],
      ],
      modules: [
        { name: "Thinking like an analyst", inPlan: true },
        { name: "Spreadsheets", inPlan: true },
        { name: "SQL basics", inPlan: true },
        { name: "Statistics for analysts", inPlan: true },
        { name: "Data visualization with Tableau", inPlan: true },
        {
          name: "Python for analysts",
          inPlan: false,
          covers: [
            "Write basic Python for data work",
            "Load a spreadsheet into pandas",
            "Clean missing and messy values",
            "Group and summarize data with pandas",
            "Chart a trend with matplotlib",
          ],
        },
        { name: "Portfolio project", inPlan: true },
        { name: "Job search", inPlan: true },
      ],
      tools: ["Spreadsheet (Google Sheets or Excel)", "SQL", "Tableau"],
      diagnosticQuestion: "Which chart shows how sales changed month by month?",
      diagnosticOptions: ["A line chart", "A pie chart", "A table of totals"],
    },
    exam: {
      title: "SAT in March",
      name: "SAT",
      badge: "S",
      date: "2027-03-13",
      daysLeft: 130,
      minutesPerDay: 45,
      coverage: 0.52,
      preparation: 0.13,
      // getExamAreaColor for these areas, as the app colors them.
      areaColors: { "Reading and Writing": "general", Math: "languages" },
      subjects: [
        { name: "Reading and Writing", progress: 0.16, often: ["Words in context", "Transitions"] },
        { name: "Math", progress: 0.11, often: ["Linear equations", "Percentages"] },
      ],
      mock: {
        label: "Practice test 1",
        low: 1180,
        high: 1280,
        right: 31,
        wrong: 9,
        blank: 0,
        areas: [
          ["Reading and Writing", 580, 630],
          ["Math", 600, 650],
        ],
      },
      mistakes: [
        ["If 3x + 7 = 22, what is x?", "contentGap"],
        ["Which choice best states the main idea of the passage?", "misread"],
        ["A shirt costs $40 after a 20% discount. What was the original price?", "trap"],
        ["Which transition best connects the two sentences?", "time"],
        ['What does "novel" most nearly mean in line 12?', "guessed"],
      ],
      speaking: { exam: "IELTS", band: "6.5–7.0" },
    },
    language: {
      title: "Speak Spanish in Mexico City",
      badge: "S",
      learner: "en",
      target: "es",
      units: [
        ["Renting an apartment", "Ask about the rent, the deposit and what's included."],
        ["At the doctor", "Say what hurts and understand the advice."],
        ["Your first day at work", "Introduce yourself and ask how things work."],
      ],
      word: {
        word: "quedarse",
        respelling: "keh-DAHR-seh",
        meaning: "to stay",
        tip: "Tap the r once, quickly, like the tt in “butter”.",
        note: "Here it means staying somewhere, like a hotel or a flat.",
        distractors: ["irse", "llegar"],
        lesson: "Where you'll stay",
      },
      call: {
        character: "Mariana",
        role: "Landlord · Mexico City",
        lines: [
          ["them", "Hola. ¿Cuánto tiempo se va a quedar?"],
          ["me", "Seis meses. Vengo por trabajo."],
          ["them", "Perfecto. El depósito es de un mes de renta."],
        ],
        wentWell: "You asked about the deposit clearly.",
        improve: 'Say "me voy a quedar" for plans you\'ve made.',
        words: ["depósito", "quedarse"],
      },
      pattern: {
        title: '"Ser" and "estar"',
        wrong: "Soy cansado.",
        right: "Estoy cansado.",
        translation: "I’m tired.",
        rule: "For how you feel right now, use estar.",
        rows: [
          ["ser", "+ what something is", "Soy de Chicago"],
          ["estar", "+ how it is now", "Estoy cansado"],
        ],
        times: 2,
      },
    },
    learn: {
      title: "Quantum physics from scratch",
      badge: "Q",
      finishMonth: "June",
      chapters: [
        ["Functions and graphs", "3 / 3"],
        ["Exponents and scientific notation", "1 / 3"],
        ["Vectors", "0 / 2"],
        ["Inputs and outputs in quantum experiments", "0 / 11"],
      ],
      explain: "How does inflation work?",
    },
    buddyName: "Zu",
    zuAsk: "I want to study less this week",
    planEnds: ["Plan ends May 3, 2027", "Plan ends May 7, 2027"],
  },
  pt: {
    career: {
      goalText: "virar analista de dados em 6 meses. Hoje eu trabalho com vendas",
      title: "Virar analista de dados",
      badge: "V",
      date: "2027-05-03",
      daysLeft: 181,
      minutesPerDay: 60,
      coverage: 0.39,
      coverEverything: "2 h 25 min",
      lessons: [
        ["O que faz um analista de dados", "Pensar como analista"],
        ["Lendo uma planilha", "Planilhas"],
        ["Ordenar e filtrar dados", "Planilhas"],
        ["Sua primeira consulta SQL", "SQL básico"],
        ["Médias que enganam", "Estatística para analistas"],
        ["Gráficos que respondem uma pergunta", "Visualização de dados com Power BI"],
      ],
      modules: [
        { name: "Pensar como analista", inPlan: true },
        { name: "Planilhas", inPlan: true },
        { name: "SQL básico", inPlan: true },
        { name: "Estatística para analistas", inPlan: true },
        { name: "Visualização de dados com Power BI", inPlan: true },
        {
          name: "Python para analistas",
          inPlan: false,
          covers: [
            "Escrever Python básico para análise de dados",
            "Carregar uma planilha no pandas",
            "Limpar valores ausentes e bagunçados",
            "Agrupar e resumir dados com pandas",
            "Fazer um gráfico de tendência com matplotlib",
          ],
        },
        { name: "Projeto de portfólio", inPlan: true },
        { name: "Busca de emprego", inPlan: true },
      ],
      tools: ["Planilha (Google Sheets ou Excel)", "SQL", "Power BI"],
      diagnosticQuestion: "Qual gráfico mostra como as vendas mudaram mês a mês?",
      diagnosticOptions: ["Um gráfico de linhas", "Um gráfico de pizza", "Uma tabela de totais"],
    },
    exam: {
      title: "Enem 2027",
      name: "Enem",
      badge: "E",
      date: "2027-11-14",
      daysLeft: 376,
      minutesPerDay: 45,
      coverage: 0.49,
      preparation: 0.13,
      // getExamAreaColor for these areas and the short names the mock uses, as the app colors them.
      areaColors: {
        "Linguagens, Códigos e suas Tecnologias": "health",
        "Ciências Humanas e suas Tecnologias": "languages",
        "Ciências da Natureza e suas Tecnologias": "geography",
        "Matemática e suas Tecnologias": "business",
        "Ciências da Natureza": "geography",
        Matemática: "business",
      },
      subjects: [
        {
          name: "Linguagens, Códigos e suas Tecnologias",
          progress: 0.26,
          often: ["Interpretação de texto", "Funções da linguagem"],
        },
        {
          name: "Ciências Humanas e suas Tecnologias",
          progress: 0.29,
          often: ["Era Vargas", "Cidadania"],
        },
        {
          name: "Ciências da Natureza e suas Tecnologias",
          progress: 0.08,
          often: ["Ecologia", "Eletricidade"],
        },
        {
          name: "Matemática e suas Tecnologias",
          progress: 0.18,
          often: ["Porcentagem e juros", "Leitura de gráficos"],
        },
      ],
      mock: {
        label: "Simulado do 2º dia",
        low: 625,
        high: 705,
        right: 52,
        wrong: 38,
        blank: 0,
        areas: [
          ["Ciências da Natureza", 610, 690],
          ["Matemática", 640, 720],
        ],
      },
      mistakes: [
        ["Um produto custava R$ 80 e subiu 25%. Qual o novo preço?", "contentGap"],
        ["Segundo o texto, qual é a principal crítica do autor?", "misread"],
        ["Após dois descontos de 10%, qual o desconto total?", "trap"],
        ["Qual alternativa explica a função da vírgula no trecho?", "time"],
        ['O termo "efêmero" no poema significa…', "guessed"],
      ],
      essay: { title: "Redação", total: 760, comps: [160, 160, 120, 160, 160] },
    },
    language: {
      title: "Falar inglês para morar em Londres",
      badge: "F",
      learner: "pt",
      target: "en",
      units: [
        ["Na imigração", "Responder às perguntas na chegada e dizer onde vai ficar."],
        ["Alugando um apartamento", "Perguntar o aluguel, o depósito e o que está incluso."],
        ["Entrevista de emprego", "Falar da sua experiência com confiança."],
      ],
      word: {
        word: "stay",
        respelling: "STEI",
        meaning: "ficar",
        tip: "Comece direto com o som de s seguido de t: diga STEI, não is-TEI.",
        note: "Aqui, “stay” significa ficar hospedado em algum lugar.",
        distractors: ["leave", "stop"],
        lesson: "Onde você vai ficar",
      },
      call: {
        character: "Officer Daniels",
        role: "Imigração · Londres",
        lines: [
          ["them", "Good morning. What's the purpose of your visit?"],
          ["me", "I'm here to study. My course starts in March."],
          ["them", "And where will you be staying?"],
        ],
        wentWell: "Você explicou o motivo da viagem com clareza.",
        improve: 'Use "I\'ll be staying" para falar de planos.',
        words: ["purpose", "staying"],
      },
      pattern: {
        title: "“Since” e “for”",
        wrong: "I live here since 2020.",
        right: "I've lived here since 2020.",
        translation: "Moro aqui desde 2020.",
        rule: "Começou no passado e continua? Use have + particípio.",
        rows: [
          ["since", "+ quando começou", "since 2020"],
          ["for", "+ quanto tempo", "for 6 years"],
        ],
        times: 2,
      },
    },
    learn: {
      title: "Física quântica do zero",
      badge: "F",
      finishMonth: "junho",
      chapters: [
        ["Funções e gráficos", "3 / 3"],
        ["Expoentes e notação científica", "1 / 3"],
        ["Vetores", "0 / 2"],
        ["Entradas e saídas em experimentos quânticos", "0 / 11"],
      ],
      explain: "Como funciona a inflação?",
    },
    buddyName: "Zu",
    zuAsk: "Quero estudar menos esta semana",
    planEnds: ["Plano termina em 3 de maio de 2027", "Plano termina em 7 de maio de 2027"],
  },
} as const;

/** An exam area's color key, from the learner's exam data above. */
export function areaColor(lang: Lang, name: string): ExamAreaColorKey {
  const colors: Record<string, ExamAreaColorKey> = story[lang].exam.areaColors;
  const color = colors[name];
  if (!color) throw new Error(`No area color for "${name}" in ${lang}`);
  return color;
}
