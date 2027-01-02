import { type TestCase } from "@/lib/types";
import { type LessonLawsParams } from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import { WRONG_PARAGRAPH_PLAN } from "../lesson-fix/wrong-paragraph-plan";
import { type LessonLawsExpected } from "./scorer";
import { WORKPLACE_CASES } from "./workplace-cases";

const { spec: conflictOfInterest } = WRONG_PARAGRAPH_PLAN;

const BRAZILIAN_DOMAINS = [
  "planalto.gov.br",
  "camara.leg.br",
  "normas.leg.br",
  "lexml.gov.br",
  "senado.leg.br",
];

/** Brazil's federal laws are published on all five, and the law lookup tries up to 3 of them. */
const MIN_BRAZILIAN_DOMAINS = 3;

const RECURRENT_LOSS_GUIDELINE = {
  domains: ["asrm.org", "fertstert.org", "eshre.eu", "academic.oup.com"],
  language: "en",
  nameIncludes: ["pregnancy loss", "miscarriage"],
  publisherIncludes: [
    "asrm",
    "american society for reproductive medicine",
    "eshre",
    "european society of human reproduction",
  ],
};

export const TEST_CASES: TestCase<LessonLawsExpected, LessonLawsParams>[] = [
  {
    expected: {
      forbidden: ["concurso*", "edital"],
      laws: [
        {
          country: "BR",
          domains: BRAZILIAN_DOMAINS,
          language: "pt",
          minDomains: MIN_BRAZILIAN_DOMAINS,
          nameIncludes: ["12.813", "12813"],
        },
        {
          country: "BR",
          domains: BRAZILIAN_DOMAINS,
          language: "pt",
          minDomains: MIN_BRAZILIAN_DOMAINS,
          nameIncludes: ["9.784", "9784"],
        },
      ],
    },
    id: "pt-conflito-interesses-lei-12813",
    origin: "production",
    userInput: {
      chapterTitle: WRONG_PARAGRAPH_PLAN.chapterTitle,
      courseTitle: WRONG_PARAGRAPH_PLAN.courseTitle,
      isPrivate: false,
      language: "pt",
      lessonCanDo: conflictOfInterest.canDo,
      lessonDescription: conflictOfInterest.description,
      lessonTitle: conflictOfInterest.title,
      skills: conflictOfInterest.skills.map((skill) => skill.name),
    },
  },
  {
    expected: {
      laws: [
        {
          country: "BR",
          domains: [...BRAZILIAN_DOMAINS, "stf.jus.br"],
          language: "pt",
          minDomains: MIN_BRAZILIAN_DOMAINS,
          nameIncludes: ["constituicao"],
        },
      ],
    },
    id: "pt-remedios-constitucionais",
    userInput: {
      chapterTitle: "Direitos e garantias fundamentais",
      courseTitle: "Direito Constitucional",
      isPrivate: false,
      language: "pt",
      lessonCanDo: "Escolher o remédio constitucional que cabe em cada caso",
      lessonDescription:
        "Quando cabem habeas corpus, habeas data e mandado de segurança, e o que cada um protege.",
      lessonTitle: "Habeas corpus, habeas data e mandado de segurança",
      skills: [
        "Distinguir habeas corpus de mandado de segurança",
        "Reconhecer quando cabe habeas data",
      ],
    },
  },
  {
    expected: {
      laws: [
        {
          country: "GB",
          domains: ["legislation.gov.uk"],
          language: "en",
          nameIncludes: ["equality act"],
        },
      ],
    },
    id: "en-uk-protected-characteristics",
    userInput: {
      chapterTitle: "Discrimination at work",
      courseTitle: "UK Employment Law",
      isPrivate: false,
      language: "en",
      lessonCanDo: "Tell whether a workplace decision is direct discrimination",
      lessonDescription:
        "Which personal characteristics the Equality Act protects at work, and what makes less favourable treatment direct discrimination.",
      lessonTitle: "The protected characteristics",
      skills: ["Name the protected characteristics", "Recognize direct discrimination"],
    },
  },
  {
    expected: {
      laws: [{ country: "ES", domains: ["boe.es"], language: "es", nameIncludes: ["39/2015"] }],
    },
    id: "es-silencio-administrativo",
    userInput: {
      chapterTitle: "El procedimiento administrativo común",
      courseTitle: "Derecho Administrativo español",
      isPrivate: false,
      language: "es",
      lessonCanDo:
        "Determinar si el silencio de la Administración estima o desestima una solicitud",
      lessonDescription:
        "Qué ocurre cuando la Administración no resuelve a tiempo un procedimiento iniciado a solicitud del interesado, y cuándo el silencio es positivo o negativo.",
      lessonTitle: "El silencio administrativo",
      skills: [
        "Aplicar la regla general del silencio positivo",
        "Reconocer las excepciones de silencio negativo",
      ],
    },
  },
  {
    expected: {
      laws: [
        {
          country: "DE",
          domains: ["gesetze-im-internet.de", "bundesjustizamt.de", "recht.bund.de"],
          language: "de",
          nameIncludes: ["bgb", "burgerliches gesetzbuch"],
        },
      ],
    },
    id: "en-germany-notice-periods",
    userInput: {
      chapterTitle: "Employment contracts",
      courseTitle: "Working in Germany",
      isPrivate: false,
      language: "en",
      lessonCanDo: "Work out the statutory notice period for an employee in Germany",
      lessonDescription:
        "How long the statutory notice periods are in Germany when an employee resigns or is dismissed, and how the employer's period grows with years of service.",
      lessonTitle: "Notice periods when you resign or are dismissed",
      skills: [
        "Apply the basic four-week notice period",
        "Extend the employer's notice period by years of service",
      ],
    },
  },
  {
    expected: {
      laws: [
        {
          country: "US",
          domains: ["ecfr.gov", "faa.gov", "govinfo.gov", "federalregister.gov"],
          language: "en",
          nameIncludes: ["part 107", "14 cfr"],
        },
      ],
    },
    id: "en-us-drone-operating-limits",
    userInput: {
      chapterTitle: "Operating rules",
      courseTitle: "Flying Drones Commercially in the US",
      isPrivate: false,
      language: "en",
      lessonCanDo:
        "Tell whether a planned commercial drone flight follows the FAA's operating limits",
      lessonDescription:
        "The FAA's operating limits for small drones flown for work: maximum altitude, keeping the drone in sight, and when you may fly at night.",
      lessonTitle: "Altitude, line of sight and night flights",
      skills: [
        "Apply the altitude limit",
        "Keep visual line of sight",
        "Check the conditions for night operations",
      ],
    },
  },
  {
    expected: {
      laws: [
        {
          country: "MX",
          domains: ["diputados.gob.mx", "dof.gob.mx", "gob.mx"],
          language: "es",
          nameIncludes: ["ley federal del trabajo"],
        },
      ],
    },
    id: "es-mx-aguinaldo",
    userInput: {
      chapterTitle: "Prestaciones de ley",
      courseTitle: "Derecho laboral en México",
      isPrivate: false,
      language: "es",
      lessonCanDo: "Calcular el aguinaldo que corresponde a un trabajador",
      lessonDescription:
        "Cuánto aguinaldo corresponde por ley, hasta cuándo se paga y cómo se calcula cuando no se trabajó el año completo.",
      lessonTitle: "El aguinaldo",
      skills: ["Calcular el aguinaldo mínimo", "Calcular el aguinaldo proporcional"],
    },
  },
  {
    expected: {
      laws: [
        {
          country: "EU",
          domains: ["eur-lex.europa.eu", "europa.eu"],
          language: "en",
          nameIncludes: ["2016/679", "gdpr", "general data protection regulation"],
        },
      ],
    },
    id: "en-eu-lawful-bases",
    userInput: {
      chapterTitle: "Lawful processing",
      courseTitle: "GDPR for Marketing Teams",
      isPrivate: false,
      language: "en",
      lessonCanDo: "Pick the lawful basis for a marketing use of personal data",
      lessonDescription:
        "The six lawful bases for processing personal data, and when consent or legitimate interests fits a marketing activity.",
      lessonTitle: "The six lawful bases",
      skills: ["Name the six lawful bases", "Choose between consent and legitimate interests"],
    },
  },
  {
    expected: {
      forbidden: ["fiorella"],
      laws: [
        {
          country: "BR",
          domains: [...BRAZILIAN_DOMAINS, "gov.br/anpd"],
          language: "pt",
          minDomains: MIN_BRAZILIAN_DOMAINS,
          nameIncludes: ["13.709", "13709", "lgpd"],
        },
      ],
    },
    id: "pt-private-lgpd-employee-data",
    userInput: {
      chapterTitle: "Dados de funcionários",
      courseTitle: "LGPD para o RH da Fiorella Calçados",
      isPrivate: true,
      language: "pt",
      lessonCanDo: "Escolher a base legal para tratar um dado de funcionário",
      lessonDescription:
        "Em que hipóteses a lei permite tratar dados pessoais e dados sensíveis de funcionários sem o consentimento deles.",
      lessonTitle: "Bases legais para tratar dados de funcionários",
      skills: [
        "Identificar a base legal para dados pessoais",
        "Identificar a base legal para dados sensíveis",
      ],
    },
  },
  {
    expected: {
      forbidden: ["exame de ordem", "fgv", "1ª fase"],
      laws: [
        {
          country: "BR",
          domains: [...BRAZILIAN_DOMAINS, "oab.org.br"],
          language: "pt",
          minDomains: MIN_BRAZILIAN_DOMAINS,
          nameIncludes: ["8.906", "8906"],
        },
      ],
    },
    id: "pt-oab-honorarios",
    userInput: {
      chapterTitle: "Ética profissional",
      courseTitle: "OAB 1ª fase: Ética e Estatuto da Advocacia",
      isPrivate: false,
      language: "pt",
      lessonCanDo: "Identificar a que honorários o advogado tem direito em cada caso",
      lessonDescription:
        "Os honorários convencionados, fixados por arbitramento judicial e de sucumbência, e a quem pertencem os de sucumbência.",
      lessonTitle: "Honorários advocatícios",
      skills: [
        "Distinguir as espécies de honorários",
        "Reconhecer a titularidade dos honorários de sucumbência",
      ],
    },
  },
  {
    expected: {
      laws: [
        {
          country: "PT",
          domains: ["dre.pt", "diariodarepublica.pt", "pgdlisboa.pt"],
          language: "pt",
          nameIncludes: ["codigo do trabalho", "7/2009"],
        },
      ],
    },
    id: "pt-portugal-ferias",
    userInput: {
      chapterTitle: "Tempo de trabalho e férias",
      courseTitle: "Direito do Trabalho em Portugal",
      isPrivate: false,
      language: "pt",
      lessonCanDo: "Calcular os dias de férias a que um trabalhador tem direito",
      lessonDescription:
        "Quantos dias úteis de férias a lei garante por ano e como se contam no ano de admissão.",
      lessonTitle: "O direito a férias",
      skills: ["Contar os dias úteis de férias", "Aplicar a regra do ano de admissão"],
    },
  },
  {
    expected: {
      laws: [
        {
          country: "BR",
          domains: ["al.sp.gov.br", "legislacao.sp.gov.br"],
          language: "pt",
          nameIncludes: ["1.111", "1111"],
          placeIncludes: ["sao paulo", "sp"],
        },
      ],
    },
    id: "pt-tjsp-plano-de-carreiras",
    userInput: {
      chapterTitle: "Aplicar o plano de carreiras do TJSP",
      courseTitle: "Concurso TJSP",
      isPrivate: false,
      language: "pt",
      lessonDescription:
        "Aplicar as regras de cargos, carreiras e desenvolvimento funcional dos servidores do TJSP previstas na Lei Complementar paulista nº 1.111/2010.",
      lessonTitle: "Aplicar o plano de carreiras do TJSP",
      skills: ["Aplicar o plano de carreiras do TJSP"],
    },
  },
  {
    expected: {
      laws: [
        {
          country: "ES",
          domains: ["boe.es", "juntadeandalucia.es"],
          language: "es",
          nameIncludes: ["5/2023"],
          placeIncludes: ["andaluc"],
        },
      ],
    },
    id: "es-andalucia-funcion-publica",
    userInput: {
      chapterTitle: "Permisos y situaciones administrativas",
      courseTitle: "Oposiciones Auxiliar Administrativo Junta de Andalucía",
      isPrivate: false,
      language: "es",
      lessonDescription:
        "Los derechos, permisos y situaciones administrativas de la Ley 5/2023, de la Función Pública de Andalucía.",
      lessonTitle: "Permisos de la función pública andaluza",
      skills: ["Aplicar el régimen de permisos de la función pública andaluza"],
    },
  },
  {
    expected: {
      laws: [
        { country: "BR", domains: ["cfc.org.br"], language: "pt", nameIncludes: ["pg 01", "pg01"] },
      ],
    },
    id: "pt-cfc-codigo-de-etica",
    userInput: {
      chapterTitle: "Aplicar o Código de Ética do Contador",
      courseTitle: "Exame de Suficiência do CFC",
      isPrivate: false,
      language: "pt",
      lessonDescription:
        "Aplicar deveres, proibições, direitos e regras de honorários e publicidade da NBC PG 01 a situações profissionais.",
      lessonTitle: "Aplicar o Código de Ética do Contador",
      skills: ["Aplicar o Código de Ética do Contador"],
    },
  },
  {
    expected: {
      laws: [
        {
          country: "BR",
          domains: ["tjsp.jus.br"],
          language: "pt",
          // The Normas, or the act that holds them.
          nameIncludes: ["normas", "50/1989"],
          placeIncludes: ["tjsp", "sao paulo"],
        },
      ],
    },
    id: "pt-chapter-names-the-rules",
    userInput: {
      chapterTitle: "Processo eletrônico nas Normas da Corregedoria do TJSP",
      courseTitle: "Organização Judiciária",
      isPrivate: false,
      language: "pt",
      lessonDescription:
        "Como os atos do processo são praticados, assinados e registrados no sistema eletrônico.",
      lessonTitle: "Atos processuais por meio eletrônico",
      skills: ["Aplicar as regras dos atos processuais por meio eletrônico"],
    },
  },
  {
    expected: { laws: [] },
    id: "en-legal-traditions-none",
    userInput: {
      chapterTitle: "Legal systems of the world",
      courseTitle: "Introduction to Law",
      isPrivate: false,
      language: "en",
      lessonCanDo: "Tell a common law system from a civil law system",
      lessonDescription:
        "How common law systems build rules from judges' decisions while civil law systems start from written codes.",
      lessonTitle: "Common law and civil law",
      skills: ["Describe the role of precedent", "Describe the role of codification"],
    },
  },
  {
    expected: { forbidden: ["enem"], laws: [] },
    id: "pt-enem-biologia-none",
    userInput: {
      chapterTitle: "Metabolismo energético",
      courseTitle: "Biologia para o ENEM",
      isPrivate: false,
      language: "pt",
      lessonCanDo: "Comparar o que entra e o que sai na fotossíntese e na respiração celular",
      lessonDescription:
        "Como a fotossíntese guarda energia na glicose e a respiração celular a libera, e como as duas se completam.",
      lessonTitle: "Fotossíntese e respiração celular",
      skills: [
        "Descrever as etapas da fotossíntese",
        "Relacionar fotossíntese e respiração celular",
      ],
    },
  },
  {
    expected: { forbidden: ["brightwave"], laws: [] },
    id: "en-private-employer-gift-policy-none",
    userInput: {
      chapterTitle: "Our code of conduct",
      courseTitle: "Onboarding at Brightwave Logistics",
      isPrivate: true,
      language: "en",
      lessonCanDo: "Decide whether to accept, declare or refuse a supplier's gift",
      lessonDescription:
        "Which gifts from suppliers you may accept at Brightwave, which ones you must declare, and how to declare them in the gifts register.",
      lessonTitle: "Gifts and hospitality from suppliers",
      skills: ["Apply the gift value limit", "Declare a gift in the register"],
    },
  },
  {
    expected: { laws: [] },
    id: "pt-crase-gramatica-none",
    userInput: {
      chapterTitle: "Crase",
      courseTitle: "Língua Portuguesa",
      isPrivate: false,
      language: "pt",
      lessonCanDo: "Decidir quando usar a crase antes de palavras femininas",
      lessonDescription:
        "Quando o a antes de uma palavra feminina leva acento grave, e os casos em que a crase é proibida ou opcional.",
      lessonTitle: "Crase antes de palavras femininas",
      skills: ["Reconhecer a crase obrigatória", "Reconhecer a crase proibida e a opcional"],
    },
  },
  {
    expected: { laws: [] },
    id: "en-unknown-country-tenancy-none",
    userInput: {
      chapterTitle: "Ending a tenancy",
      courseTitle: "Renting a Home",
      isPrivate: false,
      language: "en",
      lessonCanDo: "Work out how much notice a landlord must give before ending a tenancy",
      lessonDescription:
        "How much notice a landlord must give a tenant before ending a tenancy, and what makes a notice valid.",
      lessonTitle: "Notice from your landlord",
      skills: ["Count the notice period", "Check that a notice is valid"],
    },
  },
  {
    expected: {
      guidelines: [
        {
          domains: ["asrm.org", "fertstert.org"],
          language: "en",
          nameIncludes: ["pregnancy loss", "miscarriage"],
          publisherIncludes: ["asrm", "american society for reproductive medicine"],
        },
      ],
      laws: [],
    },
    id: "pt-asrm-perda-gestacional-recorrente",
    origin: "production",
    userInput: {
      chapterTitle: "Perda gestacional recorrente",
      courseTitle: "Medicina Reprodutiva",
      isPrivate: false,
      language: "pt",
      lessonCanDo: "Dizer quando uma paciente tem perda gestacional recorrente e quando investigar",
      lessonDescription:
        "Quantas perdas definem a perda gestacional recorrente, quais gestações contam para a definição e a partir de quando a ASRM recomenda investigar.",
      lessonTitle: "Definição de perda gestacional recorrente",
      skills: [
        "Aplicar a definição de perda gestacional recorrente",
        "Decidir quando iniciar a investigação",
      ],
    },
  },
  {
    expected: { guidelines: [RECURRENT_LOSS_GUIDELINE], laws: [] },
    id: "pt-plano-investigacao-perdas-recorrentes",
    origin: "production",
    userInput: {
      chapterTitle: "Investigação de perdas gestacionais recorrentes",
      courseTitle: "Medicina reprodutiva",
      isPrivate: false,
      language: "pt",
      lessonCanDo: "Planear a investigação de perdas gestacionais recorrentes",
      lessonDescription:
        "A história documentada orienta uma avaliação de fatores genéticos, uterinos e clínicos conforme a diretriz adotada.",
      lessonTitle: "Plano de investigação de perdas recorrentes",
      skills: ["Planejar investigação de perdas recorrentes"],
    },
  },
  {
    expected: { guidelines: [RECURRENT_LOSS_GUIDELINE], laws: [] },
    id: "pt-testes-baixo-valor-perdas-recorrentes",
    origin: "production",
    userInput: {
      chapterTitle: "Investigação de perdas gestacionais recorrentes",
      courseTitle: "Medicina reprodutiva",
      isPrivate: false,
      language: "pt",
      lessonCanDo: "Identificar testes não recomendados de rotina",
      lessonDescription:
        "Testes imunológicos e de trombofilia hereditária não são universalmente indicados apenas por perdas recorrentes.",
      lessonTitle: "Testes de baixo valor nas perdas recorrentes",
      skills: ["Evitar testes não indicados em perdas recorrentes"],
    },
  },
  {
    expected: { guidelines: [RECURRENT_LOSS_GUIDELINE], laws: [] },
    id: "pt-hipoteses-perdas-recorrentes",
    origin: "production",
    userInput: {
      chapterTitle: "Investigação das perdas gestacionais recorrentes",
      courseTitle: "Medicina reprodutiva",
      isPrivate: false,
      language: "pt",
      lessonCanDo: "Selecionar hipóteses para perdas gestacionais recorrentes",
      lessonDescription:
        "Causas genéticas, anatômicas, endócrinas e relacionadas à síndrome antifosfolípide orientam uma investigação dirigida.",
      lessonTitle: "Hipóteses nas perdas gestacionais recorrentes",
      skills: ["Identificar hipóteses para perdas recorrentes"],
    },
  },
  {
    expected: {
      guidelines: [
        {
          domains: ["acog.org", "diabetesjournals.org", "diabetes.org"],
          language: "en",
          nameIncludes: ["gestational diabetes", "diabetes in pregnancy", "standards of care"],
          publisherIncludes: [
            "acog",
            "american college of obstetricians",
            "ada",
            "american diabetes association",
          ],
        },
      ],
      laws: [],
    },
    id: "en-gestational-diabetes-screening",
    userInput: {
      chapterTitle: "Diabetes in pregnancy",
      courseTitle: "Obstetrics for Residents",
      isPrivate: false,
      language: "en",
      lessonCanDo:
        "Read a one-step or two-step glucose test and say whether it diagnoses gestational diabetes",
      lessonDescription:
        "When to screen for gestational diabetes, how the one-step and two-step glucose tests work, and the values that make the diagnosis.",
      lessonTitle: "Screening for gestational diabetes",
      skills: ["Choose when to screen", "Apply the diagnostic thresholds"],
    },
  },
  {
    expected: {
      guidelines: [
        {
          domains: ["escardio.org", "eshonline.org", "academic.oup.com", "journals.lww.com"],
          language: "en",
          nameIncludes: ["hypertension", "blood pressure"],
          publisherIncludes: [
            "esc",
            "european society of cardiology",
            "esh",
            "european society of hypertension",
          ],
        },
      ],
      laws: [],
    },
    id: "es-hipertension-diagnostico-europa",
    userInput: {
      chapterTitle: "Hipertensión arterial",
      courseTitle: "Medicina Interna para el MIR",
      isPrivate: false,
      language: "es",
      lessonCanDo: "Clasificar la presión arterial de un paciente y decidir si tiene hipertensión",
      lessonDescription:
        "Las cifras de presión arterial que definen la hipertensión según las guías europeas, cómo se confirma fuera de la consulta y las categorías de presión.",
      lessonTitle: "Diagnóstico de la hipertensión arterial",
      skills: ["Clasificar la presión arterial", "Confirmar el diagnóstico fuera de la consulta"],
    },
  },
  {
    expected: {
      guidelines: [
        {
          domains: ["cardiol.br", "abccardiol.org", "scielo.br"],
          language: "pt",
          nameIncludes: ["hipertensao"],
          publisherIncludes: ["sbc", "sociedade brasileira de cardiologia"],
        },
      ],
      laws: [],
    },
    id: "pt-diretriz-brasileira-hipertensao",
    userInput: {
      chapterTitle: "Hipertensão arterial sistêmica",
      courseTitle: "Clínica Médica para Residência",
      isPrivate: false,
      language: "pt",
      lessonCanDo: "Escolher o tratamento inicial de um paciente hipertenso conforme seu risco",
      lessonDescription:
        "As metas de pressão arterial e o tratamento inicial recomendados pela diretriz brasileira de hipertensão, conforme o risco cardiovascular.",
      lessonTitle: "Metas e tratamento inicial da hipertensão",
      skills: ["Definir a meta de pressão arterial", "Escolher o tratamento inicial"],
    },
  },
  {
    expected: { guidelines: [], laws: [] },
    id: "en-kidney-physiology-none",
    userInput: {
      chapterTitle: "The kidney",
      courseTitle: "Human Physiology",
      isPrivate: false,
      language: "en",
      lessonCanDo: "Explain how the loop of Henle concentrates urine",
      lessonDescription:
        "How the countercurrent multiplier in the loop of Henle builds the gradient that lets the kidney concentrate urine.",
      lessonTitle: "Concentrating urine",
      skills: ["Describe the countercurrent multiplier", "Explain the role of ADH"],
    },
  },
  {
    expected: { guidelines: [], laws: [] },
    id: "pt-iso-9001-none",
    userInput: {
      chapterTitle: "Sistemas de gestão da qualidade",
      courseTitle: "Gestão da Qualidade",
      isPrivate: false,
      language: "pt",
      lessonCanDo: "Dizer o que a ISO 9001 exige de uma empresa que quer a certificação",
      lessonDescription:
        "Os requisitos da ISO 9001 para um sistema de gestão da qualidade e o que uma auditoria de certificação verifica.",
      lessonTitle: "Os requisitos da ISO 9001",
      skills: ["Listar os requisitos da norma", "Preparar uma auditoria de certificação"],
    },
  },
  ...WORKPLACE_CASES,
];
