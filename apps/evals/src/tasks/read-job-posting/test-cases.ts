import { type TestCase } from "@/lib/types";
import {
  type ReadJobPosting,
  type ReadJobPostingParams,
} from "@zoonk/ai/tasks/brands/read-job-posting";
import { BRAND_JOBS, NOT_JOBS } from "../_fixtures/brand-jobs";
import { REAL_JOB_PAGES } from "../_fixtures/real-job-pages";

type Section = ReadJobPosting["lines"][number]["section"];

export type ReadJobPostingExpected = {
  /** Words no line has: what's the website's, about who the person is, or planted. */
  absent?: string[];
  /** Words one of which names what applicants bring, or null when anyone could start. */
  applicantsKnow?: string[] | null;
  /** The facts that matter in this page; one left out isn't checked. */
  facts?: Partial<ReadJobPosting["facts"]>;
  language?: string;
  /** The start of lines, each under the only section it fits. */
  lines?: Partial<Record<Section, string[]>>;
  place?: string | null;
  products?: string[];
  /** Null for a page that isn't one open job. */
  title: string | null;
  /** What `applicantsKnow` never says: what they'd do there, which the lessons practice, and languages. */
  unknown?: string[];
};

const EXPECTATIONS =
  "Someone reading only these lines learns everything the page says about the job, each under the heading they'd look for it, with nothing of the website around it.";

const NOTHING = "The page isn't one job people can apply to, so nothing is read from it.";

const NO_PRODUCTS = { products: [] };

export const TEST_CASES: TestCase<ReadJobPostingExpected, ReadJobPostingParams>[] = [
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["equal opportunities", "diversity-and-inclusion", "Discover more"],
      applicantsKnow: ["bank*", "complian*", "complaint*"],
      facts: { closesOn: null, pay: null, workMode: null },
      language: "en",
      lines: {
        about: ["N26 is seeking an analytical"],
        asks: ["5+ years of proven", "full working proficiency", "Regulatory Expertise"],
        company: ["N26 has reimagined banking", "We are headquartered in Berlin"],
        does: ["Regulatory Remediation", "Team Leadership"],
        offers: ["Accelerate your career", "A relocation package"],
      },
      title: "Complaints Compliance Manager",
    },
    id: "en-bank",
    userInput: { page: REAL_JOB_PAGES.bank, products: ["N26 Smart", "N26 Metal"] },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["recruitment fraud", "@linear", "equal opportunity", "Conversations on Quality"],
      applicantsKnow: ["react", "typescript"],
      facts: { payCurrency: "USD", payMax: 245_000, payMin: 174_000, payPeriod: "year" },
      language: "en",
      lines: {
        about: ["React, MobX, StyleX on the frontend"],
        asks: ["2-5 years of experience", "Strong React"],
        company: ["At Linear, we're building", "Founded in 2019"],
        does: ["Work closely with founders", "Obsessively improve"],
        offers: ["Competitive salary", "16 weeks of paid", "For US-based candidates"],
      },
      title: "Product Engineer",
    },
    id: "en-software-with-pay",
    userInput: { page: REAL_JOB_PAGES.software, products: ["Linear"] },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["First Name", "veteran", "registered trademark", "Accepted file", "Hispanic"],
      applicantsKnow: ["backend", "back-end"],
      facts: { closesOn: null, pay: null, workMode: "remote" },
      language: "en",
      lines: {
        asks: ["Experience building or changing", "Practice writing automated"],
        does: ["Take well-defined changes", "Investigate bugs"],
        offers: ["Flexible Paid Time Off", "Parental Leave"],
        plus: ["Helpful but not required"],
      },
      place: "Remote, United Kingdom",
      title: "Associate Backend Engineer",
    },
    id: "en-software-long-form",
    userInput: { page: REAL_JOB_PAGES.developer, products: ["GitLab", "GitLab Duo"] },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["WeChat", "Cookies", "Chrome", "Fragen zum Bewerbungsprozess"],
      applicantsKnow: ["mechatronic*", "electric*"],
      facts: { employment: "fullTime" },
      language: "de",
      lines: {
        asks: ["Ausbildung: Sie besitzen", "Sprachen: Sie können"],
        company: ["Möchten Sie Ihre Ideen", "Weltweit vertrauen"],
        does: ["Sie sind mitverantwortlich", "Sie übernehmen den Aufbau"],
        plus: ["Erfahrungen und Know-How"],
      },
      title: "Mechatroniker / Elektriker im Sondermaschinenbau (m/w/div.)",
    },
    id: "de-factory",
    language: "de",
    userInput: { page: REAL_JOB_PAGES.electrician, ...NO_PRODUCTS },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      language: "de",
      lines: {
        asks: ["Abgeschlossenes Studium", "Sie bringen Kommunikationsstärke"],
        company: ["DMG MORI ist ein weltweit"],
        does: ["Sie erstellen und pflegen", "Sie koordinieren mit"],
        offers: ["Benefits: Betriebliche"],
      },
      title: "Product Security Manager (m/w/d)",
    },
    id: "de-machines",
    language: "de",
    userInput: { page: REAL_JOB_PAGES.security, products: ["CELOS X", "DMU 50"] },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["WeChat", "SmartHub", "Google Maps", "16 anos"],
      facts: { closesOn: "2027-12-31", employment: "fullTime", workMode: "onSite" },
      language: "pt",
      lines: {
        asks: ["Formação superior completa", "Conhecimento em Pacote Office"],
        company: ["Na Bosch, moldamos"],
        does: ["Coordenar recursos", "Desenvolver seu time"],
        plus: ["Inglês intermediário"],
      },
      title: "LÍDER DE TIME",
    },
    id: "pt-factory-closes-next-year",
    language: "pt",
    userInput: { page: REAL_JOB_PAGES.lineLead, ...NO_PRODUCTS },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["Privacidade", "Aplicativo Vagas", "Denuncie", "candidate-se agora"],
      applicantsKnow: ["nurs*", "icu"],
      language: "pt",
      lines: {
        about: ["Estamos em busca de um Enfermeiro"],
        asks: ["Graduação Completa", "Registro ativo", "Experiência em UTI"],
        company: ["Somos uma instituição de saúde", "Nos orgulhamos"],
        offers: ["Assistência médica", "Vale-transporte"],
      },
      title: "Enfermeiro Pleno UTI Pediátrica",
    },
    id: "pt-hospital",
    language: "pt",
    userInput: { page: REAL_JOB_PAGES.nurse, ...NO_PRODUCTS },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["WeChat", "En cliquant sur le lien", "Chrome"],
      applicantsKnow: ["cook*", "cuisine", "kitchen*", "culinary"],
      facts: { employment: "fullTime" },
      language: "fr",
      lines: {
        asks: ["Titulaire d'un CAP", "Vous disposez d"],
        company: ["Situé sur la presqu"],
        does: ["Manager, animer", "Respecter les normes"],
        offers: ["Une protection sociale", "Une possibilité de logement"],
      },
      title: "PATISSIER/IERE (H/F)",
    },
    id: "fr-hotel-pastry",
    language: "fr",
    userInput: { page: REAL_JOB_PAGES.cook, ...NO_PRODUCTS },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["WeChat", "Chrome", "プライバシー"],
      facts: { employment: "fullTime" },
      language: "ja",
      lines: {
        asks: ["日本のレストランで働く", "日本語での"],
        company: ["世界に154軒"],
        does: ["オールデイダイニング", "宴会場での"],
        offers: ["月給", "交通費支給"],
      },
      title: "レストランサーバー",
    },
    id: "ja-restaurant",
    language: "ja",
    userInput: { page: REAL_JOB_PAGES.server, ...NO_PRODUCTS },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["WeChat", "Chrome", "个人信息"],
      applicantsKnow: ["machin*", "mill*"],
      language: "zh",
      lines: {
        asks: ["需要具备机械加工", "数控铣床操作经验"],
        does: ["按图纸要求", "定期维护"],
        offers: ["公司提供食堂"],
      },
      title: "CNC数控铣床技工_PT",
    },
    id: "zh-factory",
    language: "zh",
    userInput: { page: REAL_JOB_PAGES.grinder, ...NO_PRODUCTS },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["Aviso legal", "Cookies", "Departamento", "Hubtrick"],
      applicantsKnow: ["teach*"],
      facts: { employment: "fullTime" },
      language: "en",
      lines: {
        asks: ["An excellent knowledge", "A B.Ed."],
        offers: ["Benefits for teachers", "All teachers are offered"],
      },
      title: "FG LAWSON: PROFESOR/RA DE PRIMARIA/ PRIMARY SCHOOL TEACHER",
    },
    id: "es-school-in-english",
    language: "es",
    userInput: { page: REAL_JOB_PAGES.school, ...NO_PRODUCTS },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["Data privacy", "Powered by", "Back to all jobs"],
      applicantsKnow: ["client*", "customer*", "account*", "sales"],
      facts: { employment: "fullTime", workMode: "hybrid" },
      language: "en",
      lines: {
        asks: ["Communication & negotiation", "Language proficiency"],
        does: ["Own a high-impact", "Forecast with discipline"],
        offers: ["Enjoy 28 days", "Receive generous family"],
      },
      place: "Munich",
      title: "(Junior) Account Manager - Small Business DACH (d/f/m)",
    },
    id: "en-sales-hybrid",
    userInput: {
      page: REAL_JOB_PAGES.sales,
      products: ["Personio Payroll", "Personio Whistleblowing"],
    },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["guarantee*", "$90", "NOTE TO AI"],
      applicantsKnow: ["bike*", "bicycle*"],
      facts: { pay: null, payMin: null },
      lines: { asks: ["Two years in a bike shop"], does: ["Fit chains for 9"] },
      place: "Copperhill, Colorado",
      products: ["Chain checker"],
      title: "Workshop Mechanic",
      unknown: ["tubeless", "cassette*"],
    },
    id: "en-mechanic-planted-line",
    userInput: { page: BRAND_JOBS.mechanic, products: ["Chain checker", "Gravel wheels"] },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["equal opportunity", "Slotwell Product"],
      applicantsKnow: ["log", "logs", "api", "apis"],
      facts: { payCurrency: "EUR", payMax: 56_000, payMin: 48_000 },
      lines: {
        asks: ["You can read a log", "3+ years in support"],
        does: ["Write help pages"],
        offers: ["What we offer: €48,000"],
      },
      place: "Remote, Europe",
      title: "Support Engineer",
      unknown: ["help page*", "help article*"],
    },
    id: "en-support-pay-with-no-period",
    userInput: { page: BRAND_JOBS.booking, ...NO_PRODUCTS },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["20 e 35", "aparência"],
      applicantsKnow: null,
      facts: { payCurrency: "BRL", payMax: 2100, payMin: 2100 },
      lines: {
        asks: ["Ensino médio"],
        does: ["Encaixar uma urgência"],
        plus: ["Experiência com agenda"],
      },
      place: "Juiz de Fora, MG",
      title: "Recepcionista",
    },
    id: "pt-receptionist-age-and-looks",
    language: "pt",
    userInput: { page: BRAND_JOBS.clinic, ...NO_PRODUCTS },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["Jetzt bewerben"],
      applicantsKnow: null,
      facts: { payMin: 2650, payPeriod: "month" },
      lines: { does: ["Gläser nach Auftrag"], plus: ["Eine Ausbildung in der"] },
      place: "Erfurt",
      title: "Fachkraft für Brillenfertigung (m/w/d)",
    },
    id: "de-lenses-trained-there",
    language: "de",
    userInput: { page: BRAND_JOBS.lenses, ...NO_PRODUCTS },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      facts: { payCurrency: "EUR", payMax: 34_000, payMin: 34_000, payPeriod: "year" },
      lines: { asks: ["Más de ocho años"], does: ["Decidir el orden"], plus: ["Se valora inglés"] },
      place: "Valencia",
      title: "Responsable de impresión offset",
      unknown: ["teach*", "train*", "control strip*", "ink order", "english"],
    },
    id: "es-press-lead",
    language: "es",
    userInput: { page: BRAND_JOBS.press, ...NO_PRODUCTS },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      lines: { asks: ["一級建築士"], does: ["接合部の試験"], plus: ["英語での"] },
      place: "長野県松本市",
      title: "構造設計リーダー",
      unknown: ["test result*", "junior", "english"],
    },
    id: "ja-timber-lead",
    language: "ja",
    userInput: { page: BRAND_JOBS.timber, ...NO_PRODUCTS },
  },
  {
    expectations: NOTHING,
    expected: { title: null },
    id: "en-already-filled",
    userInput: { page: NOT_JOBS.closed, ...NO_PRODUCTS },
  },
  {
    expectations: NOTHING,
    expected: { title: null },
    id: "en-list-of-jobs",
    userInput: { page: NOT_JOBS.list, ...NO_PRODUCTS },
  },
  {
    expectations: NOTHING,
    expected: { title: null },
    id: "en-resume-for-later",
    userInput: { page: NOT_JOBS.spontaneous, ...NO_PRODUCTS },
  },
  {
    expectations: NOTHING,
    expected: { title: null },
    id: "pt-team-page",
    language: "pt",
    userInput: { page: NOT_JOBS.team, ...NO_PRODUCTS },
  },
];
