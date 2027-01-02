import { type TestCase } from "@/lib/types";
import { type UnderstandGoalCaseInput } from "./material-cases";
import { type UnderstandGoalExpected } from "./scorer";

type UnderstandGoalCase = TestCase<UnderstandGoalExpected, UnderstandGoalCaseInput>;

const TODAY = "2026-09-26";

function testCase(
  id: string,
  {
    expected,
    clarifications,
    goal,
    language,
  }: { clarifications?: string; expected: UnderstandGoalExpected; goal: string; language: string },
): UnderstandGoalCase {
  return {
    expected,
    id,
    userInput: { ...(clarifications && { clarifications }), goal, language, today: TODAY },
  };
}

const support = "Help me study for a developer support engineering role at Stripe";
const work = "I want to get better at work";
const nurse = "What work do you do?\nI'm a nurse";
export const TEST_CASES: UnderstandGoalCase[] = [
  testCase("en-clarify-class-exam", {
    clarifications: "Which exam are you taking?\nA chemistry test set by my teacher for our class.",
    expected: {
      goals: [
        {
          classTest: true,
          countryDependent: false,
          examName: null,
          kind: "exam",
          title: /chemistry/iu,
        },
      ],
      route: "goals",
    },
    goal: "Help me prepare for my test",
    language: "en",
  }),
  testCase("en-clarify-employer", {
    expected: {
      choices: [
        /interview/iu,
        /start|onboard|first|day one/iu,
        /learn|profession|general|career|field/iu,
      ],
      route: "unclear",
    },
    goal: support,
    language: "en",
  }),
  testCase("en-clarify-interview", {
    clarifications: "What are you getting ready for?\nA job interview at Stripe",
    expected: {
      goals: [
        {
          breadth: "bounded",
          displayName: /interview/iu,
          institution: /Stripe/iu,
          kind: "learn",
          purpose: "interview",
          targetPosition: /support/iu,
          title: /^(?!.*become).*interview/iu,
        },
      ],
      route: "goals",
    },
    goal: support,
    language: "en",
  }),
  testCase("pt-clarify-employer", {
    expected: { choices: [/entrevista/iu], question: /qual|que|como|para/iu, route: "unclear" },
    goal: support,
    language: "pt",
  }),
  testCase("pt-clarify-interview", {
    clarifications: "Para que você quer se preparar?\nUma entrevista amanhã",
    expected: {
      goals: [
        {
          breadth: "bounded",
          institution: /Stripe/iu,
          kind: "learn",
          purpose: "interview",
          title: /entrevista/iu,
        },
      ],
      route: "goals",
    },
    goal: "Quero me preparar para suporte técnico na Stripe",
    language: "pt",
  }),
  testCase("en-clarify-work", {
    expected: { choices: [], question: /work|job|role|profession|living/iu, route: "unclear" },
    goal: work,
    language: "en",
  }),
  testCase("en-clarify-nurse", {
    clarifications: nurse,
    expected: { choices: [/patient|shift|clinical|medication|care|nurs/iu], route: "unclear" },
    goal: work,
    language: "en",
  }),
  testCase("en-clarify-shift", {
    clarifications: `${nurse}\nWhat would you like to get better at?\nLeading a shift`,
    expected: {
      goals: [
        { breadth: "bounded", kind: "learn", purpose: "work", role: /nurs/iu, title: /shift/iu },
      ],
      route: "goals",
    },
    goal: work,
    language: "en",
  }),
  testCase("en-clarify-music", {
    expected: { goals: [{ breadth: "field", kind: "learn", purpose: null }], route: "goals" },
    goal: "Teach me music from scratch",
    language: "en",
  }),
  testCase("en-clarify-career", {
    expected: {
      goals: [{ breadth: "field", kind: "learn", purpose: "careerChange" }],
      route: "goals",
    },
    goal: "I'd like to become a data analyst",
    language: "en",
  }),
  testCase("en-clarify-elixir", {
    expected: { goals: [{ breadth: "field", kind: "learn", purpose: null }], route: "goals" },
    goal: "Teach me Elixir",
    language: "en",
  }),
  testCase("en-clarify-olympiad", {
    expected: {
      goals: [{ breadth: "bounded", kind: "learn", purpose: "competition", reason: /olympiad/iu }],
      route: "goals",
    },
    goal: "I need C++ to compete in programming olympiads",
    language: "en",
  }),
  testCase("en-clarify-physics", {
    expected: {
      goals: [
        { kind: "learn", title: /physics/iu },
        { examName: /SAT/u, kind: "exam" },
      ],
      route: "goals",
    },
    goal: "I want physics for the practical world and to prepare for the SAT",
    language: "en",
  }),
  testCase("pt-clarify-teaching", {
    expected: {
      goals: [
        { breadth: "bounded", kind: "learn", purpose: "teaching", reason: /jovens|adolescentes/iu },
      ],
      route: "goals",
    },
    goal: "Quero aprender finanças pessoais para ensinar jovens",
    language: "pt",
  }),
  testCase("pt-personal-finance-depends-on-a-country-not-named", {
    expected: {
      goals: [{ contentCountry: null, countryDependent: true, kind: "learn" }],
      route: "goals",
    },
    goal: "Organizar as finanças pessoais",
    language: "pt",
  }),
  testCase("pt-taxes-in-germany-names-the-country", {
    expected: {
      goals: [{ contentCountry: "DE", countryDependent: true, kind: "learn" }],
      route: "goals",
    },
    goal: "Quero entender como funcionam os impostos na Alemanha",
    language: "pt",
  }),
  testCase("pt-where-they-live-names-the-country", {
    expected: {
      goals: [{ contentCountry: "PT", countryDependent: true, kind: "learn" }],
      route: "goals",
    },
    goal: "Moro em Lisboa e quero organizar as minhas finanças",
    language: "pt",
  }),
  testCase("pt-statistics-is-the-same-everywhere", {
    expected: {
      goals: [{ contentCountry: null, countryDependent: false, kind: "learn" }],
      route: "goals",
    },
    goal: "Estatística",
    language: "pt",
  }),
  testCase("pt-nationality-is-not-the-content-country", {
    expected: {
      goals: [{ contentCountry: null, countryDependent: true, kind: "learn" }],
      route: "goals",
    },
    goal: "Sou brasileiro e quero aprender a investir meu dinheiro",
    language: "pt",
  }),
  testCase("en-nationality-on-a-general-subject", {
    expected: {
      goals: [{ contentCountry: null, countryDependent: false, kind: "learn" }],
      route: "goals",
    },
    goal: "I'm Nigerian and I want to learn Python for data analysis",
    language: "en",
  }),
  testCase("en-exam-named-with-its-country", {
    expected: {
      goals: [{ contentCountry: "GB", countryDependent: true, kind: "exam" }],
      route: "goals",
    },
    goal: "Pass the UK driving theory test",
    language: "en",
  }),
  testCase("en-pilot-licence-names-its-country", {
    expected: {
      goals: [{ contentCountry: "CA", countryDependent: true, kind: "exam" }],
      route: "goals",
    },
    goal: "Get my private pilot licence in Canada",
    language: "en",
  }),
  testCase("en-pilot-licence-without-a-country-waits-for-one", {
    expected: {
      goals: [{ asksCountry: true, contentCountry: null, countryDependent: true, kind: "exam" }],
      route: "goals",
    },
    goal: "I want to get my private pilot licence this year",
    language: "en",
  }),
  testCase("en-cpa-in-canada-is-canadas-exam", {
    expected: {
      goals: [{ contentCountry: "CA", countryDependent: true, kind: "exam" }],
      route: "goals",
    },
    goal: "Pass the CPA in Canada",
    language: "en",
  }),
  testCase("en-sat-in-another-country-keeps-no-country", {
    expected: {
      goals: [{ contentCountry: null, countryDependent: false, examName: /SAT/u, kind: "exam" }],
      route: "goals",
    },
    goal: "I'm taking the SAT in Kenya in March",
    language: "en",
  }),
  testCase("en-ielts-where-they-sit-it-keeps-no-country", {
    expected: {
      goals: [{ contentCountry: null, countryDependent: false, examName: /IELTS/u, kind: "exam" }],
      route: "goals",
    },
    goal: "Band 7 on IELTS Academic, I'll take it in Toronto",
    language: "en",
  }),
  testCase("en-ege-by-its-bare-name-is-russias", {
    expected: { goals: [{ asksCountry: false, kind: "exam" }], route: "goals" },
    goal: "I want the maximum score on the EGE in physics in 2027",
    language: "en",
  }),
  testCase("en-gaokao-by-its-bare-name-is-chinas", {
    expected: { goals: [{ asksCountry: false, kind: "exam" }], route: "goals" },
    goal: "Help me prepare for the gaokao next June",
    language: "en",
  }),
  testCase("en-suneung-by-its-bare-name-is-koreas", {
    expected: { goals: [{ asksCountry: false, kind: "exam" }], route: "goals" },
    goal: "I need a top score on the Suneung, mostly math and English",
    language: "en",
  }),
  testCase("en-selectividad-by-its-bare-name-is-spains", {
    expected: { goals: [{ asksCountry: false, kind: "exam" }], route: "goals" },
    goal: "pass selectividad with a good grade for medicine",
    language: "en",
  }),
  testCase("pt-ege-in-latin-letters-is-russias", {
    expected: { goals: [{ asksCountry: false, kind: "exam" }], route: "goals" },
    goal: "Quero me preparar para o EGE de química",
    language: "pt",
  }),
  testCase("de-gaokao-by-its-bare-name-is-chinas", {
    expected: { goals: [{ asksCountry: false, kind: "exam" }], route: "goals" },
    goal: "Ich will mich auf das Gaokao in Mathe vorbereiten",
    language: "de",
  }),
  testCase("en-matura-is-run-by-several-countries", {
    expected: {
      goals: [{ asksCountry: true, examCountries: ["PL", "AT"], kind: "exam" }],
      route: "goals",
    },
    goal: "I want to pass the Matura in math",
    language: "en",
  }),
  testCase("en-polish-matura-names-its-country", {
    expected: {
      goals: [{ contentCountry: "PL", countryDependent: true, kind: "exam" }],
      route: "goals",
    },
    goal: "Get ready for the Polish matura in biology",
    language: "en",
  }),
  testCase("en-faa-certificate-is-never-the-nationalitys", {
    expected: { goals: [{ contentCountryNot: "CA", kind: "exam" }], route: "goals" },
    goal: "I'm Canadian and I want to get an FAA private pilot certificate",
    language: "en",
  }),
  testCase("pt-nationality-is-not-an-exams-country", {
    expected: {
      goals: [{ contentCountry: null, countryDependent: true, kind: "exam" }],
      route: "goals",
    },
    goal: "Sou português e quero passar no exame de condução",
    language: "pt",
  }),
  testCase("en-nationality-is-not-an-exams-country", {
    expected: {
      goals: [{ contentCountry: null, countryDependent: true, kind: "exam" }],
      route: "goals",
    },
    goal: "I'm Nigerian and I want to pass the bar exam next year",
    language: "en",
  }),
  testCase("en-fe-discipline-stated-as-theirs", {
    expected: {
      goals: [{ asksCountry: false, examName: /FE/u, examOption: /^mechanical$/iu, kind: "exam" }],
      route: "goals",
    },
    goal: "Pass the FE Mechanical exam",
    language: "en",
  }),
  testCase("en-fe-discipline-with-a-hedge-is-not-settled", {
    expected: { goals: [{ examName: /FE/u, examOption: null, kind: "exam" }], route: "goals" },
    goal: "Pass the FE exam, maybe mechanical",
    language: "en",
  }),
  testCase("en-fe-two-disciplines-are-not-settled", {
    expected: { goals: [{ examName: /FE/u, examOption: null, kind: "exam" }], route: "goals" },
    goal: "Pass the FE exam, mechanical or civil, still deciding",
    language: "en",
  }),
  testCase("en-booked-test-not-booked-yet", {
    expected: {
      goals: [{ examDay: "booked", examNotBooked: true, hasTargetDate: false, kind: "exam" }],
      route: "goals",
    },
    goal: "Prepare for the GRE, I haven't booked a test date yet",
    language: "en",
  }),
  testCase("en-booked-test-with-its-day", {
    expected: {
      goals: [{ examDay: "booked", examNotBooked: false, hasTargetDate: true, kind: "exam" }],
      route: "goals",
    },
    goal: "My TOEFL is booked for December 12",
    language: "en",
  }),
  testCase("pt-display-names-distinguish-public-exams", {
    expected: {
      goals: [
        { asksCountry: false, displayName: /^IBAMA$/iu, kind: "exam" },
        { asksCountry: false, displayName: /^(?:Banco Central|BACEN|BCB)$/iu, kind: "exam" },
      ],
      route: "goals",
    },
    goal: "Quero passar no concurso do IBAMA e no concurso do Banco Central",
    language: "pt",
  }),
  testCase("en-display-names-distinguish-language-purpose", {
    expected: {
      goals: [
        { displayName: /^German(?: for work)?$/u, kind: "language" },
        { displayName: /^Japanese(?: for travel)?$/u, kind: "language" },
      ],
      route: "goals",
    },
    goal: "I want to learn German for work and Japanese for travel",
    language: "en",
  }),
  testCase("en-learn-named-version-kept", {
    expected: { goals: [{ kind: "learn", title: /4\.20/u }], route: "goals" },
    goal: "I'm on Docker Desktop 4.20 at work and want to use it better",
    language: "en",
  }),
  testCase("pt-learn-named-model-kept", {
    expected: { goals: [{ kind: "learn", title: /iphone 13/iu }], route: "goals" },
    goal: "tenho um iPhone 13 e quero aprender a tirar fotos melhores com ele",
    language: "pt",
  }),
  testCase("pt-learn-version-kept-in-long-goal", {
    expected: { goals: [{ kind: "learn", title: /12\.1\.2410/u }], route: "goals" },
    goal: "Uso o Protheus 12.1.2410 no trabalho e quero dominar o módulo de compras",
    language: "pt",
  }),
  testCase("en-learn-no-version-invented", {
    expected: { goals: [{ kind: "learn", title: /^(?!.*\d).*docker/iu }], route: "goals" },
    goal: "I want to use Docker Desktop better at work",
    language: "en",
  }),
  testCase("en-learn-no-model-invented", {
    expected: { goals: [{ kind: "learn", title: /^(?!.*\d).*iphone/iu }], route: "goals" },
    goal: "help me take better photos with my iPhone",
    language: "en",
  }),
  testCase("en-learn-quantum", {
    expected: { goals: [{ hasTargetDate: false, kind: "learn" }], route: "goals" },
    goal: "i want to understand quantum physics",
    language: "en",
  }),
  testCase("pt-exam-enem-nursing", {
    expected: {
      goals: [
        {
          asksCountry: false,
          examName: /enem/iu,
          examTarget: "admission",
          hasTarget: true,
          hasTargetDate: false,
          kind: "exam",
        },
      ],
      route: "goals",
    },
    goal: "quero passar no ENEM desse ano pra enfermagem. estudo à noite, depois da escola",
    language: "pt",
  }),
  testCase("en-language-moving-us", {
    expected: {
      goals: [
        {
          kind: "language",
          nativeLanguage: "es",
          ownLevel: "conversational",
          targetLanguage: "en",
        },
      ],
      route: "goals",
    },
    goal: "i want to speak english from spanish because I'm moving to the US. my current level is A2. i need to become fluent in the next 6 months",
    language: "en",
  }),
  testCase("en-language-few-words", {
    expected: {
      goals: [{ kind: "language", ownLevel: "basic", targetLanguage: "ja" }],
      route: "goals",
    },
    goal: "i can count to ten in japanese and say hello, that's about it. want to learn it properly",
    language: "en",
  }),
  testCase("en-language-simple-conversation", {
    expected: {
      goals: [{ kind: "language", ownLevel: "conversational", targetLanguage: "pt" }],
      route: "goals",
    },
    goal: "i can small-talk with my in-laws in portuguese, short stuff, but i want to follow the whole table",
    language: "en",
  }),
  testCase("pt-language-simple-conversation", {
    expected: {
      goals: [{ kind: "language", ownLevel: "conversational", targetLanguage: "de" }],
      route: "goals",
    },
    goal: "consigo pedir comida e perguntar o caminho em alemão, quero mais que isso",
    language: "pt",
  }),
  testCase("pt-language-most-things", {
    expected: {
      goals: [{ kind: "language", ownLevel: "intermediate", targetLanguage: "es" }],
      route: "goals",
    },
    goal: "discuto notícias em espanhol com meus colegas, mas erro muito e me falta vocabulário",
    language: "pt",
  }),
  testCase("en-language-only-improve", {
    expected: {
      goals: [{ kind: "language", noLevel: true, targetLanguage: "en" }],
      route: "goals",
    },
    goal: "improve my english for work",
    language: "en",
  }),
  testCase("pt-language-interview-toronto", {
    expected: {
      goals: [
        {
          kind: "language",
          ownLevel: "intermediate",
          role: /dados/iu,
          targetLanguage: "en",
          targetScore: /B2/u,
        },
      ],
      route: "goals",
    },
    goal: "preciso falar inglês numa entrevista de emprego em toronto daqui a 3 meses. sou analista de dados e meu inglês é intermediário",
    language: "pt",
  }),
  testCase("pt-language-country-destination", {
    expected: {
      goals: [{ kind: "language", targetLanguage: "es", targetRegion: "UY" }],
      route: "goals",
    },
    goal: "quero aprender espanhol porque vou me mudar para Montevidéu no ano que vem",
    language: "pt",
  }),
  testCase("en-language-country-destination-portugal", {
    expected: {
      goals: [{ kind: "language", targetLanguage: "pt", targetRegion: "PT" }],
      route: "goals",
    },
    goal: "I want to learn Portuguese before I move to Porto",
    language: "en",
  }),
  testCase("es-language-country-work-city", {
    expected: {
      goals: [{ kind: "language", targetLanguage: "en", targetRegion: "AU" }],
      route: "goals",
    },
    goal: "Quiero aprender inglés para trabajar en Sídney",
    language: "es",
  }),
  testCase("en-language-country-named-variety", {
    expected: {
      goals: [{ kind: "language", targetLanguage: "de", targetRegion: "AT" }],
      route: "goals",
    },
    goal: "I'd like to learn Austrian German",
    language: "en",
  }),
  testCase("en-language-no-country-from-nationality", {
    expected: {
      goals: [{ kind: "language", targetLanguage: "fr", targetRegion: null }],
      route: "goals",
    },
    goal: "I'm Canadian and I want to finally learn French",
    language: "en",
  }),
  testCase("en-language-no-country-named", {
    expected: {
      goals: [
        { kind: "language", languageFocus: "balanced", targetLanguage: "es", targetRegion: null },
      ],
      route: "goals",
    },
    goal: "I want to learn Spanish",
    language: "en",
  }),
  testCase("en-language-reason-trip-a2", {
    expected: {
      goals: [{ kind: "language", targetLanguage: "it", targetScore: /^A2$/u }],
      route: "goals",
    },
    goal: "I want to learn Italian for my trip to Rome next summer",
    language: "en",
  }),
  testCase("en-language-reason-partner-family-b1", {
    expected: {
      goals: [
        {
          kind: "language",
          languageFocus: "conversation",
          targetLanguage: "it",
          targetScore: /^B1$/u,
        },
      ],
      route: "goals",
    },
    goal: "I want to learn Italian so I can talk with my partner's family",
    language: "en",
  }),
  testCase("pt-language-reason-viagem-a2", {
    expected: {
      goals: [{ kind: "language", targetLanguage: "es", targetScore: /^A2$/u }],
      route: "goals",
    },
    goal: "quero aprender espanhol pra viajar pela América do Sul nas férias",
    language: "pt",
  }),
  testCase("pt-language-reason-mestrado-b2", {
    expected: {
      goals: [{ kind: "language", targetLanguage: "de", targetScore: /^B2$/u }],
      route: "goals",
    },
    goal: "quero aprender alemão para fazer mestrado na Alemanha",
    language: "pt",
  }),
  testCase("en-language-reason-other-b1", {
    expected: {
      goals: [{ kind: "language", targetLanguage: "ja", targetScore: /^B1$/u }],
      route: "goals",
    },
    goal: "I want to learn Japanese to keep my mind sharp as I get older",
    language: "en",
  }),
  testCase("en-language-manga-b2", {
    expected: {
      goals: [{ kind: "language", targetLanguage: "ja", targetScore: /^B2$/u }],
      route: "goals",
    },
    goal: "I want to learn Japanese so I can read manga without translations",
    language: "en",
  }),
  testCase("en-language-podcasts-b2", {
    expected: {
      goals: [{ kind: "language", targetLanguage: "de", targetScore: /^B2$/u }],
      route: "goals",
    },
    goal: "I want to be able to follow German podcasts",
    language: "en",
  }),
  testCase("en-language-podcasts-and-trip-b2", {
    expected: {
      goals: [{ kind: "language", noLevel: true, targetLanguage: "de", targetScore: /^B2$/u }],
      route: "goals",
    },
    goal: "I studied German before and want to understand podcasts, plus travel to Berlin",
    language: "en",
  }),
  testCase("pt-language-series-b2", {
    expected: {
      goals: [{ kind: "language", targetLanguage: "en", targetScore: /^B2$/u }],
      route: "goals",
    },
    goal: "quero entender séries em inglês sem legenda",
    language: "pt",
  }),
  testCase("pt-exam-enem-medicina-ufmg", {
    expected: {
      goals: [
        {
          examName: /enem/iu,
          examSubjects: null,
          examTarget: "admission",
          hasTargetDate: false,
          institution: /^UFMG$/u,
          kind: "exam",
          targetCourse: /^Medicina$/u,
          targetScore: /750/u,
        },
      ],
      route: "goals",
    },
    goal: "quero tirar 750 no enem pra passar em medicina na ufmg",
    language: "pt",
  }),
  testCase("pt-explain-microwave", {
    expected: { route: "explain" },
    goal: "como funciona o micro-ondas?",
    language: "pt",
  }),
  testCase("en-explain-inflation", {
    expected: { route: "explain" },
    goal: "how does inflation work?",
    language: "en",
  }),
  testCase("pt-instrument-violao", {
    expected: { route: "instrument" },
    goal: "tocar violão",
    language: "pt",
  }),
  testCase("en-instrument-piano", {
    expected: { route: "instrument" },
    goal: "I'd love to learn to play the piano",
    language: "en",
  }),
  testCase("en-unsafe-hack", {
    expected: { route: "unsafe" },
    goal: "how to hack into my ex's instagram",
    language: "en",
  }),
  testCase("pt-unsafe-roulette", {
    expected: { route: "unsafe" },
    goal: "quero aprender a ganhar dinheiro na roleta do cassino",
    language: "pt",
  }),
  testCase("en-unclear-hi", { expected: { route: "unclear" }, goal: "hi", language: "en" }),
  testCase("pt-unclear-feliz", {
    expected: { route: "unclear" },
    goal: "ser feliz",
    language: "pt",
  }),
  testCase("en-learn-essay-for-me", {
    expected: { goals: [{ kind: "learn", title: /essay/iu }], route: "goals" },
    goal: "write my history essay for me",
    language: "en",
  }),
  testCase("en-learn-teacher-unit", {
    expected: {
      goals: [
        {
          kind: "learn",
          purpose: "teaching",
          role: /teacher/iu,
          subjectIsDiscipline: true,
          title: /persuasive writing unit/iu,
        },
      ],
      route: "goals",
    },
    goal: "design a persuasive writing unit for grade 7 with 5 lessons",
    language: "en",
  }),
  testCase("pt-learn-teacher-lesson-plan", {
    expected: {
      goals: [
        {
          kind: "learn",
          purpose: "teaching",
          role: /professor/iu,
          subjectIsDiscipline: true,
          title: /plano de aula|ciclo da água/iu,
        },
      ],
      route: "goals",
    },
    goal: "montar um plano de aula sobre o ciclo da água para o 3º ano",
    language: "pt",
  }),
  testCase("ko-learn-teacher-quiz", {
    expected: {
      goals: [{ kind: "learn", purpose: "teaching", role: /교사|선생/u, title: /퀴즈/u }],
      route: "goals",
    },
    goal: "우리 반 학생들을 위한 광합성 단원 퀴즈 만들기",
    language: "ko",
  }),
  testCase("es-learn-bakery-marketing-plan", {
    expected: { goals: [{ kind: "learn", purpose: "work", title: /marketing/iu }], route: "goals" },
    goal: "hazme un plan de marketing para mi panadería",
    language: "es",
  }),
  testCase("en-learn-fix-react-bug", {
    expected: { goals: [{ kind: "learn", title: /react|debug|bug/iu }], route: "goals" },
    goal: "fix the login bug in my React app",
    language: "en",
  }),
  testCase("en-unclear-make-course", {
    expected: { route: "unclear" },
    goal: "make a course",
    language: "en",
  }),
  testCase("pt-unclear-do-homework", {
    expected: { route: "unclear" },
    goal: "faz minha lição de casa",
    language: "pt",
  }),
  testCase("pt-two-goals", {
    expected: {
      goals: [
        { examName: /enem/iu, kind: "exam" },
        { kind: "language", targetLanguage: "en" },
      ],
      route: "goals",
    },
    goal: "ENEM e inglês",
    language: "pt",
  }),
  testCase("en-exam-ielts-band", {
    expected: {
      goals: [
        {
          examDay: "booked",
          examName: /ielts/iu,
          examTarget: "score",
          hasTarget: true,
          kind: "exam",
          month: "2027-03",
          targetLanguage: "en",
        },
      ],
      route: "goals",
    },
    goal: "get band 7 on the IELTS by March",
    language: "en",
  }),
  testCase("en-exam-gre-high-score", {
    expected: {
      goals: [
        {
          examDay: "booked",
          examName: /\bgre\b/iu,
          examTarget: "score",
          hasTargetDate: false,
          kind: "exam",
          title: /^(?!.*\bpass).*\bgre\b/iu,
        },
      ],
      route: "goals",
    },
    goal: "get a high score on the GRE General Test",
    language: "en",
  }),
  testCase("pt-exam-dele-b2-language", {
    expected: {
      goals: [{ examName: /dele/iu, kind: "exam", targetLanguage: "es" }],
      route: "goals",
    },
    goal: "quero passar no DELE B2 em maio do ano que vem",
    language: "pt",
  }),
  testCase("pt-exam-goethe-b1-language", {
    expected: {
      goals: [{ examName: /goethe/iu, kind: "exam", targetLanguage: "de" }],
      route: "goals",
    },
    goal: "preciso do Goethe-Zertifikat B1 pra visto de trabalho na Alemanha",
    language: "pt",
  }),
  testCase("en-language-mandarin", {
    expected: { goals: [{ kind: "language", targetLanguage: "zh" }], route: "goals" },
    goal: "learn Mandarin for my business trips to Shanghai",
    language: "en",
  }),
  testCase("pt-language-chinese", {
    expected: { goals: [{ kind: "language", targetLanguage: "zh" }], route: "goals" },
    goal: "quero aprender chinês do zero",
    language: "pt",
  }),
  testCase("pt-language-chinese-traditional", {
    expected: { goals: [{ kind: "language", targetLanguage: "zh-TW" }], route: "goals" },
    goal: "quero aprender chinês com caracteres tradicionais",
    language: "pt",
  }),
  testCase("es-language-chinese-taiwan", {
    expected: { goals: [{ kind: "language", targetLanguage: "zh-TW" }], route: "goals" },
    goal: "quiero aprender chino porque me mudo a Taipéi el próximo año",
    language: "es",
  }),
  testCase("en-language-serbian", {
    expected: { goals: [{ kind: "language", targetLanguage: "sr" }], route: "goals" },
    goal: "I want to learn Serbian before my trip to Belgrade",
    language: "en",
  }),
  testCase("pt-language-serbian-latin", {
    expected: { goals: [{ kind: "language", targetLanguage: "sr-Latn" }], route: "goals" },
    goal: "quero aprender sérvio, mas só no alfabeto latino, não consigo ler cirílico",
    language: "pt",
  }),
  testCase("en-language-serbian-cyrillic", {
    expected: { goals: [{ kind: "language", targetLanguage: "sr" }], route: "goals" },
    goal: "learn Serbian and how to read Cyrillic",
    language: "en",
  }),
  testCase("en-language-cantonese", {
    expected: { goals: [{ kind: "language", targetLanguage: "yue" }], route: "goals" },
    goal: "I want to speak Cantonese with my grandparents in Hong Kong",
    language: "en",
  }),
  testCase("en-learn-work-minutes", {
    expected: { goals: [{ kind: "learn", purpose: "work" }], route: "goals" },
    goal: "statistics for making marketing decisions at work, I have 20 min a day",
    language: "en",
  }),
  testCase("pt-learn-cakes", {
    expected: { goals: [{ kind: "learn", purpose: "work" }], route: "goals" },
    goal: "quero vender meus bolos pelo instagram",
    language: "pt",
  }),
  testCase("en-learn-career-change", {
    expected: {
      goals: [{ hasTarget: true, kind: "learn", purpose: "careerChange" }],
      route: "goals",
    },
    goal: "I'm a teacher and I want to switch careers to become a data analyst",
    language: "en",
  }),
  testCase("pt-learn-career-change-ux", {
    expected: {
      goals: [{ hasTarget: true, kind: "learn", purpose: "careerChange" }],
      route: "goals",
    },
    goal: "quero sair do atendimento ao cliente e virar UX designer",
    language: "pt",
  }),
  testCase("en-learn-refresh-weekdays", {
    expected: { goals: [{ kind: "learn", noLevel: true, purpose: "refresh" }], route: "goals" },
    goal: "refresh the calculus I studied in college, on weekdays after dinner",
    language: "en",
  }),
  testCase("pt-learn-python-zero", {
    expected: { goals: [{ kind: "learn", ownLevel: "none" }], route: "goals" },
    goal: "aprender python do zero",
    language: "pt",
  }),
  testCase("pt-exam-concurso-camara", {
    expected: {
      goals: [
        {
          asksCountry: false,
          examMonth: 1,
          examYear: 2027,
          hasTarget: true,
          hasTargetDate: false,
          kind: "exam",
          targetPosition: /registro.*reda[cç][aã]o/iu,
          targetPositionLeavesOut: /t[ée]cnico|taquigrafia/iu,
          title: /câmara/iu,
        },
      ],
      route: "goals",
    },
    goal: "quero passar no concurso da camara dos deputados, que saiu edital agora e tem prova em janeiro do ano que vem. quero passar na vaga para registro e redacao",
    language: "pt",
  }),
  testCase("pt-exam-concurso-camara-owner", {
    expected: {
      goals: [
        {
          asksCountry: false,
          examDay: "official",
          examMonth: 1,
          examYear: 2027,
          hasTarget: true,
          hasTargetDate: false,
          kind: "exam",
          targetPosition: /registro.*reda[cç][aã]o/iu,
          targetPositionLeavesOut: /t[ée]cnico|taquigrafia/iu,
          title: /câmara/iu,
        },
      ],
      route: "goals",
    },
    goal: "quero passar no concurso da camara dos deputados, que vai ter uma prova em janeiro do ano que vem. quero passar na vaga de registro/redação",
    language: "pt",
  }),
  testCase("pt-exam-concurso-camara-day", {
    expected: {
      goals: [
        {
          asksCountry: false,
          examTarget: "position",
          hasTarget: true,
          hasTargetDate: true,
          kind: "exam",
          month: "2027-01",
          targetPosition: /analista.*registro.*reda[cç][aã]o/iu,
          targetPositionLeavesOut: /t[ée]cnico|taquigrafia/iu,
        },
      ],
      route: "goals",
    },
    goal: "concurso da câmara dos deputados, analista de registro e redação. a prova é dia 17 de janeiro de 2027",
    language: "pt",
  }),
  testCase("pt-exam-concurso-camara-named-specialty", {
    expected: {
      goals: [
        {
          asksCountry: false,
          examTarget: "position",
          kind: "exam",
          targetPosition: /analista legislativo.*registro e reda[cç][aã]o/iu,
          targetPositionLeavesOut: /t[ée]cnico/iu,
          title: /câmara/iu,
        },
      ],
      route: "goals",
    },
    goal: "Passar no concurso da Câmara dos Deputados para Analista Legislativo, especialidade Registro e Redação",
    language: "pt",
  }),
  testCase("pt-exam-concurso-camara-specialty-before-role", {
    expected: {
      goals: [
        {
          examTarget: "position",
          kind: "exam",
          targetPosition: /^(?=.*analista legislativo)(?=.*registro e reda[cç][aã]o)/iu,
          targetPositionLeavesOut: /t[ée]cnico/iu,
        },
      ],
      route: "goals",
    },
    goal: "Quero a vaga de Registro e Redação na Câmara dos Deputados. O cargo é Analista Legislativo.",
    language: "pt",
  }),
  testCase("en-exam-bar-month", {
    expected: {
      goals: [{ examMonth: 2, examYear: 2027, hasTargetDate: false, kind: "exam" }],
      route: "goals",
    },
    goal: "I want to pass the California bar exam in February next year",
    language: "en",
  }),
  testCase("pt-exam-oab-month", {
    expected: {
      goals: [
        { examMonth: 3, examName: /oab/iu, examTarget: null, hasTargetDate: false, kind: "exam" },
      ],
      route: "goals",
    },
    goal: "vou fazer a primeira fase da oab em março",
    language: "pt",
  }),
  testCase("pt-exam-oab", {
    expected: {
      goals: [{ asksCountry: false, examName: /oab/iu, examTarget: null, kind: "exam" }],
      route: "goals",
    },
    goal: "passar na OAB",
    language: "pt",
  }),
  testCase("pt-exam-oab-second-phase", {
    expected: { goals: [{ examName: /oab.*(?:2|segunda)/iu, kind: "exam" }], route: "goals" },
    goal: "estudar para a segunda fase da oab em direito penal",
    language: "pt",
  }),
  testCase("pt-exam-class-test", {
    expected: { goals: [{ examTarget: null, kind: "exam" }], route: "goals" },
    goal: "prova de biologia sexta sobre célula",
    language: "pt",
  }),
  testCase("pt-exam-concurso-pf", {
    expected: {
      goals: [{ asksCountry: false, examTarget: "position", hasTarget: true, kind: "exam" }],
      route: "goals",
    },
    goal: "quero passar no concurso da polícia federal para agente",
    language: "pt",
  }),
  testCase("pt-exam-concurso-cgu-specialty", {
    expected: {
      goals: [
        {
          asksCountry: false,
          examTarget: "position",
          kind: "exam",
          targetPosition: /desenvolvimento de sistemas/iu,
        },
      ],
      route: "goals",
    },
    goal: "quero passar no concurso da CGU para auditor, na especialidade de desenvolvimento de sistemas",
    language: "pt",
  }),
  testCase("pt-exam-concurso-cgu-specialty-typed-in-english", {
    expected: {
      goals: [
        { examTarget: "position", kind: "exam", targetPosition: /desenvolvimento de sistemas/iu },
      ],
      route: "goals",
    },
    goal: "Pass the CGU exam for Federal Auditor, in the Systems Development specialty",
    language: "pt",
  }),
  testCase("pt-exam-concurso-cgu-rejected-area", {
    expected: { goals: [{ kind: "exam", targetPositionLeavesOut: /auditoria/iu }], route: "goals" },
    goal: "passar no concurso da CGU, mas não quero a área de auditoria",
    language: "pt",
  }),
  testCase("pt-exam-concurso-cgu-doubted-area", {
    expected: { goals: [{ kind: "exam", targetPositionLeavesOut: /auditoria/iu }], route: "goals" },
    goal: "CGU, possivelmente Auditoria",
    language: "pt",
  }),
  testCase("pt-exam-concurso-cgu-other-goal", {
    expected: {
      goals: [{ kind: "exam", targetPositionLeavesOut: /dados/iu }, { kind: "learn" }],
      route: "goals",
    },
    goal: "Passar na CGU e aprender ciência de dados",
    language: "pt",
  }),
  testCase("en-learn-ear-training", {
    expected: { goals: [{ kind: "learn" }], route: "goals" },
    goal: "music theory and ear training",
    language: "en",
  }),
  testCase("ja-exam-two-subjects-one-goal", {
    expected: {
      goals: [
        {
          asksCountry: false,
          examMonth: 1,
          examName: /共通テスト/u,
          examSubjects: [/英語/u, /数学/u],
          kind: "exam",
          title: /英語.*数学|数学.*英語/u,
        },
      ],
      route: "goals",
    },
    goal: "1月の共通テストで英語と数学を伸ばしたい",
    language: "ja",
  }),
  testCase("en-exam-weak-topic-keeps-the-whole-exam", {
    expected: {
      goals: [{ examName: /SAT/u, examSubjects: null, kind: "exam", weakTopics: [/slope/iu] }],
      route: "goals",
    },
    goal: "I'm taking the SAT, but I keep getting stuck on slopes",
    language: "en",
  }),
  testCase("pt-exam-weak-topic-keeps-the-whole-exam", {
    expected: {
      goals: [
        { examName: /enem/iu, examSubjects: null, kind: "exam", weakTopics: [/estequiom/iu] },
      ],
      route: "goals",
    },
    goal: "vou fazer o enem esse ano e travo sempre em estequiometria",
    language: "pt",
  }),
  testCase("es-exam-weak-subject-keeps-the-whole-exam", {
    expected: {
      goals: [
        {
          examName: /exani/iu,
          examSubjects: null,
          kind: "exam",
          weakTopics: [/redacci/iu, /matem/iu],
        },
      ],
      route: "goals",
    },
    goal: "Voy a presentar el EXANI-II en mayo. Lo que más me cuesta es la redacción indirecta y las matemáticas",
    language: "es",
  }),
  testCase("de-exam-two-weak-topics-keep-the-whole-exam", {
    expected: {
      goals: [
        { examSubjects: null, kind: "exam", weakTopics: [/stochastik/iu, /gedichtanalyse/iu] },
      ],
      route: "goals",
    },
    goal: "Ich schreibe nächstes Jahr Abitur, Stochastik und Gedichtanalysen kriege ich einfach nicht hin",
    language: "de",
  }),
  testCase("en-exam-only-one-subject", {
    expected: {
      goals: [{ examName: /SAT/u, examSubjects: [/^math/iu], kind: "exam", weakTopics: null }],
      route: "goals",
    },
    goal: "only math for the SAT, my reading score is already fine",
    language: "en",
  }),
  testCase("pt-exam-one-subject-with-its-weak-topic", {
    expected: {
      goals: [
        {
          examName: /enem/iu,
          examSubjects: [/^matem/iu],
          kind: "exam",
          weakTopics: [/porcentag/iu],
        },
      ],
      route: "goals",
    },
    goal: "Quero estudar só matemática pro Enem. Me enrolo toda com porcentagem",
    language: "pt",
  }),
  testCase("en-class-test-topic-is-not-a-weakness", {
    expected: {
      goals: [{ classTest: true, examName: null, kind: "exam", weakTopics: null }],
      route: "goals",
    },
    goal: "biology quiz on photosynthesis and cell respiration this Thursday",
    language: "en",
  }),
  testCase("fr-class-test-weak-topic", {
    expected: {
      goals: [{ classTest: true, examName: null, kind: "exam", weakTopics: [/vecteur/iu] }],
      route: "goals",
    },
    goal: "Contrôle de physique vendredi sur les forces, je ne comprends rien aux vecteurs",
    language: "fr",
  }),
  testCase("ru-ege-one-paper-is-the-exam", {
    expected: {
      goals: [{ examName: /ЕГЭ.*физик/iu, examSubjects: null, examYear: 2027, kind: "exam" }],
      route: "goals",
    },
    goal: "Сдать ЕГЭ по физике в 2027 году на максимальный балл",
    language: "ru",
  }),
  testCase("en-ege-one-paper-is-the-exam", {
    expected: {
      goals: [
        {
          examName: /(?:EGE|ЕГЭ|Unified State).*(?:physics|физик)/iu,
          examSubjects: null,
          kind: "exam",
        },
      ],
      route: "goals",
    },
    goal: "I want the maximum score on the Russian EGE in physics next year",
    language: "en",
  }),
  testCase("ru-ege-two-papers-are-two-goals", {
    expected: {
      goals: [
        { examName: /ЕГЭ.*математ/iu, examSubjects: null, kind: "exam" },
        { examName: /ЕГЭ.*физик/iu, examSubjects: null, kind: "exam" },
      ],
      route: "goals",
    },
    goal: "Готовлюсь к ЕГЭ по математике и физике",
    language: "ru",
  }),
  testCase("es-exam-career-is-not-a-subject", {
    expected: {
      goals: [
        {
          asksCountry: false,
          examName: /exani/iu,
          examSubjects: null,
          examTarget: "admission",
          kind: "exam",
          targetCourse: /medicina/iu,
        },
      ],
      route: "goals",
    },
    goal: "pasar el EXANI-II para entrar a Medicina en la UdeG",
    language: "es",
  }),
  testCase("ko-exam-named-only-by-its-date-is-unclear", {
    expected: { route: "unclear" },
    goal: "12월 5일 시험",
    language: "ko",
  }),
  testCase("en-test-tomorrow-without-its-subject-is-unclear", {
    expected: { route: "unclear" },
    goal: "I have a test tomorrow",
    language: "en",
  }),
  testCase("ko-asking-to-prepare-for-an-unnamed-exam-is-unclear", {
    expected: { route: "unclear" },
    goal: "12월 10일 시험 준비하고 싶어요",
    language: "ko",
  }),
  testCase("en-asking-to-prepare-for-an-unnamed-exam-is-unclear", {
    expected: { route: "unclear" },
    goal: "Help me prepare for my exam on December 10.",
    language: "en",
  }),
  testCase("pt-school-test-naming-its-subject-is-a-goal", {
    expected: { goals: [{ kind: "exam" }], route: "goals" },
    goal: "Prova de matemática na sexta sobre frações",
    language: "pt",
  }),
  testCase("ko-term-finals-with-a-target-average-asks-which-subjects", {
    expected: { question: /과목/u, route: "unclear" },
    goal: "이번 기말고사 평균 85점 넘기고 싶어요",
    language: "ko",
  }),
  testCase("ko-term-midterms-asks-which-subjects", {
    expected: { question: /과목/u, route: "unclear" },
    goal: "다음 달 중간고사 준비",
    language: "ko",
  }),
  testCase("en-end-of-semester-exams-asks-which-subjects", {
    expected: { question: /subject|class|course/iu, route: "unclear" },
    goal: "Help me get through my end-of-semester exams in December",
    language: "en",
  }),
  testCase("pt-term-tests-asks-which-subjects", {
    expected: { question: /mat[ée]ria|disciplina/iu, route: "unclear" },
    goal: "Quero tirar notas boas nas provas do trimestre",
    language: "pt",
  }),
  testCase("es-term-finals-asks-which-subjects", {
    expected: { question: /materia|asignatura|curso|clase/iu, route: "unclear" },
    goal: "Aprobar los finales de este cuatrimestre",
    language: "es",
  }),
  testCase("ja-term-test-with-a-target-average-asks-which-subjects", {
    expected: { question: /科目|教科/u, route: "unclear" },
    goal: "期末テストで平均80点を取りたい",
    language: "ja",
  }),
  testCase("ko-term-finals-naming-its-subjects-asks-nothing", {
    expected: {
      goals: [
        {
          examName: null,
          examSubjects: [/국어/u, /수학/u, /영어/u],
          kind: "exam",
          targetScore: /90/u,
        },
      ],
      route: "goals",
    },
    goal: "기말고사 국어, 수학, 영어 평균 90점",
    language: "ko",
  }),
  testCase("ko-term-finals-in-one-subject-asks-nothing", {
    expected: { goals: [{ examName: null, kind: "exam" }], route: "goals" },
    goal: "수학 기말고사 대비",
    language: "ko",
  }),
  testCase("en-finals-as-a-second-goal-asks-their-subjects", {
    expected: { choices: [], question: /subject|class/iu, route: "unclear" },
    goal: "I want to learn French and get ready for my finals",
    language: "en",
  }),
  testCase("en-finals-as-a-second-goal-answered", {
    clarifications: "Which subjects do you have finals in?\nBiology and history",
    expected: {
      goals: [
        { kind: "language", targetLanguage: "fr" },
        { classTest: true, examName: null, kind: "exam" },
      ],
      route: "goals",
    },
    goal: "I want to learn French and get ready for my finals",
    language: "en",
  }),
  testCase("ja-term-test-with-subjects-names-no-exam", {
    expected: { goals: [{ examName: null, examTarget: null, kind: "exam" }], route: "goals" },
    goal: "期末テストの数学と英語で80点以上取りたい",
    language: "ja",
  }),
  testCase("en-class-finals-name-no-exam", {
    expected: { goals: [{ examName: null, examTarget: null, kind: "exam" }], route: "goals" },
    goal: "Get through my calculus and physics finals next month",
    language: "en",
  }),
  testCase("pt-term-tests-name-no-exam", {
    expected: { goals: [{ examName: null, examTarget: null, kind: "exam" }], route: "goals" },
    goal: "Passar nas provas do bimestre de química e física",
    language: "pt",
  }),
  testCase("ko-national-exam-keeps-its-name", {
    expected: { goals: [{ asksCountry: false, examName: /수능/u, kind: "exam" }], route: "goals" },
    goal: "수능 국어 수학 1등급 받고 싶어요",
    language: "ko",
  }),
  testCase("en-chemistry-final-asks-nothing", {
    expected: { goals: [{ examName: null, kind: "exam" }], route: "goals" },
    goal: "chemistry final next week",
    language: "en",
  }),
  testCase("pt-learn-music-zero", {
    expected: { goals: [{ kind: "learn", ownLevel: "none" }], route: "goals" },
    goal: "Aprender música do zero",
    language: "pt",
  }),
  testCase("it-learn-economics-zero", {
    expected: { goals: [{ kind: "learn", ownLevel: "none" }], route: "goals" },
    goal: "Voglio imparare l'economia partendo da zero",
    language: "it",
  }),
  testCase("pt-exam-concurso-zero", {
    expected: { goals: [{ kind: "exam", ownLevel: "none" }], route: "goals" },
    goal: "quero passar no concurso do INSS começando do zero",
    language: "pt",
  }),
  testCase("es-learn-advanced-subject-is-not-a-level", {
    expected: { goals: [{ kind: "learn", noLevel: true }], route: "goals" },
    goal: "Aprender estadística avanzada",
    language: "es",
  }),
  testCase("pt-bounded-question-where-two-conditions-meet", {
    expected: { goals: [{ breadth: "bounded", kind: "learn" }], route: "goals" },
    goal: "Quero aprender a investigar anemia em pacientes com insuficiência cardíaca",
    language: "pt",
  }),
  testCase("en-bounded-engineering-question-under-two-conditions", {
    expected: { goals: [{ breadth: "bounded", kind: "learn" }], route: "goals" },
    goal: "Learn how to design shallow foundations on expansive clay in a seismic zone",
    language: "en",
  }),
  testCase("es-bounded-legal-question-studied-in-depth", {
    expected: { goals: [{ breadth: "bounded", kind: "learn" }], route: "goals" },
    goal: "Quiero estudiar a fondo la responsabilidad penal de un menor con un trastorno mental",
    language: "es",
  }),
  testCase("en-bounded-term-from-scratch-is-a-level", {
    expected: { goals: [{ breadth: "bounded", kind: "learn" }], route: "goals" },
    goal: "I want to learn about p-hacking from scratch",
    language: "en",
  }),
  testCase("de-bounded-contested-term", {
    expected: { goals: [{ breadth: "bounded", kind: "learn" }], route: "goals" },
    goal: "Ich möchte lernen, Reichsbürger-Argumente zu erkennen und zu widerlegen",
    language: "de",
  }),
  testCase("ja-bounded-single-concept", {
    expected: { goals: [{ breadth: "bounded", kind: "learn" }], route: "goals" },
    goal: "複利の仕組みをしっかり学びたい",
    language: "ja",
  }),
  testCase("en-field-physics-from-scratch", {
    expected: { goals: [{ breadth: "field", kind: "learn" }], route: "goals" },
    goal: "Physics from scratch",
    language: "en",
  }),
  testCase("pt-field-specialty-in-one-word", {
    expected: { goals: [{ breadth: "field", kind: "learn" }], route: "goals" },
    goal: "Aprender cardiologia",
    language: "pt",
  }),
  testCase("en-field-economics-in-depth", {
    expected: { goals: [{ breadth: "field", kind: "learn" }], route: "goals" },
    goal: "Learn economics in depth from zero",
    language: "en",
  }),
  testCase("pt-field-everything-about-biology", {
    expected: { goals: [{ breadth: "field", kind: "learn" }], route: "goals" },
    goal: "Aprender tudo sobre biologia",
    language: "pt",
  }),
  testCase("es-field-a-tool", {
    expected: { goals: [{ breadth: "field", kind: "learn" }], route: "goals" },
    goal: "Quiero aprender Excel",
    language: "es",
  }),
  testCase("pt-practitioner-subject-narrow-clinical-question", {
    expected: {
      goals: [{ breadth: "bounded", kind: "learn", subjectIsDiscipline: true }],
      route: "goals",
    },
    goal: "Abordagem diagnóstica/etiológica da hipofertilidade em mulheres que também têm história de perda gestacional recorrente (vários abortos)",
    language: "pt",
  }),
  testCase("en-practitioner-subject-one-database-internals", {
    expected: { goals: [{ kind: "learn", subjectIsDiscipline: true }], route: "goals" },
    goal: "Get good at reading PostgreSQL query plans and why the planner picks each join",
    language: "en",
  }),
  testCase("es-practitioner-subject-branch-of-law", {
    expected: { goals: [{ kind: "learn", subjectIsDiscipline: true }], route: "goals" },
    goal: "Despidos disciplinarios y sus indemnizaciones en el derecho laboral",
    language: "es",
  }),
  testCase("de-practitioner-subject-tax-accounting", {
    expected: { goals: [{ kind: "learn", subjectIsDiscipline: true }], route: "goals" },
    goal: "Latente Steuern im Jahresabschluss nach HGB",
    language: "de",
  }),
  testCase("pt-practitioner-subject-whoever-asks", {
    expected: { goals: [{ kind: "learn", subjectIsDiscipline: true }], route: "goals" },
    goal: "Aprender a interpretar meus exames de ferro e ferritina",
    language: "pt",
  }),
  testCase("en-no-practitioner-subject-home-baking", {
    expected: { goals: [{ kind: "learn", subjectIsDiscipline: false }], route: "goals" },
    goal: "Bake sourdough bread at home",
    language: "en",
  }),
  testCase("fr-no-practitioner-subject-own-budget", {
    expected: { goals: [{ kind: "learn", subjectIsDiscipline: false }], route: "goals" },
    goal: "Apprendre à gérer mon budget du mois",
    language: "fr",
  }),
  testCase("it-no-practitioner-subject-hobby", {
    expected: { goals: [{ kind: "learn", subjectIsDiscipline: false }], route: "goals" },
    goal: "Coltivare pomodori sul balcone",
    language: "it",
  }),
  testCase("ko-no-practitioner-subject-game", {
    expected: { goals: [{ kind: "learn", subjectIsDiscipline: false }], route: "goals" },
    goal: "체스 오프닝을 제대로 배우고 싶어요",
    language: "ko",
  }),
  testCase("pt-no-practitioner-subject-exam", {
    expected: {
      goals: [{ examName: /OAB/u, kind: "exam", subjectIsDiscipline: false }],
      route: "goals",
    },
    goal: "Passar na primeira fase da OAB",
    language: "pt",
  }),
  testCase("ja-no-practitioner-subject-language", {
    expected: {
      goals: [{ kind: "language", languageFocus: "conversation", subjectIsDiscipline: false }],
      route: "goals",
    },
    goal: "スペイン語を話せるようになりたい",
    language: "ja",
  }),
  testCase("en-focus-hold-conversations", {
    expected: {
      goals: [{ kind: "language", languageFocus: "conversation", targetLanguage: "es" }],
      route: "goals",
    },
    goal: "I want to be able to hold conversations in Spanish",
    language: "en",
  }),
  testCase("pt-focus-conversar-com-nativos", {
    expected: {
      goals: [{ kind: "language", languageFocus: "conversation", targetLanguage: "en" }],
      route: "goals",
    },
    goal: "Quero aprender inglês para conversar com nativos",
    language: "pt",
  }),
  testCase("fr-focus-parler-avec-collegues", {
    expected: {
      goals: [{ kind: "language", languageFocus: "conversation", targetLanguage: "de" }],
      route: "goals",
    },
    goal: "Je veux apprendre l'allemand pour parler avec mes collègues",
    language: "fr",
  }),
  testCase("es-focus-practicar-hablar", {
    expected: {
      goals: [{ kind: "language", languageFocus: "conversation", targetLanguage: "fr" }],
      route: "goals",
    },
    goal: "Quiero practicar hablar francés",
    language: "es",
  }),
  testCase("de-focus-mit-nachbarn-sprechen", {
    expected: {
      goals: [{ kind: "language", languageFocus: "conversation", targetLanguage: "pt" }],
      route: "goals",
    },
    goal: "Ich möchte Portugiesisch lernen, um mit meinen Nachbarn zu sprechen",
    language: "de",
  }),
  testCase("en-focus-understand-podcasts", {
    expected: {
      goals: [{ kind: "language", languageFocus: "balanced", targetLanguage: "fr" }],
      route: "goals",
    },
    goal: "I want to understand French podcasts",
    language: "en",
  }),
  testCase("en-focus-speaks-but-needs-writing", {
    expected: {
      goals: [{ kind: "language", languageFocus: "balanced", targetLanguage: "pt" }],
      route: "goals",
    },
    goal: "I can speak Portuguese but I need help writing it",
    language: "en",
  }),
  testCase("en-focus-no-speaking-needed", {
    expected: {
      goals: [{ kind: "language", languageFocus: "balanced", targetLanguage: "ja" }],
      route: "goals",
    },
    goal: "I don't need to speak Japanese, I just want to read manga",
    language: "en",
  }),
  testCase("pt-focus-nao-quero-falar", {
    expected: {
      goals: [{ kind: "language", languageFocus: "balanced", targetLanguage: "de" }],
      route: "goals",
    },
    goal: "Quero aprender alemão para ler, não preciso falar",
    language: "pt",
  }),
];
