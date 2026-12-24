import { type Requirement } from "../../requirement-contract";

type OfficialText = Requirement["texts"][number];

const EUR_LEX = "https://eur-lex.europa.eu/eli";
const ENISA = "https://www.enisa.europa.eu";
const READ_ON = "2026-12-23";

export const AI_ACT: OfficialText = {
  id: "ai-act",
  name: "AI Act",
  readOn: READ_ON,
  title: "Regulation (EU) 2024/1689 on artificial intelligence, as amended in July 2026",
  url: `${EUR_LEX}/reg/2024/1689/2026-07-27`,
};

export const AI_LITERACY_ANSWERS: OfficialText = {
  id: "ai-literacy-answers",
  name: "European Commission, AI literacy",
  readOn: READ_ON,
  title: "AI Literacy - Questions & Answers",
  url: "https://digital-strategy.ec.europa.eu/en/faqs/ai-literacy-questions-answers",
};

export const GDPR: OfficialText = {
  id: "gdpr",
  name: "GDPR",
  readOn: READ_ON,
  title: "Regulation (EU) 2016/679 on the protection of personal data",
  url: `${EUR_LEX}/reg/2016/679/oj`,
};

export const NIS_2: OfficialText = {
  id: "nis-2",
  name: "NIS2",
  readOn: READ_ON,
  title: "Directive (EU) 2022/2555 on a high common level of cybersecurity across the Union",
  url: `${EUR_LEX}/dir/2022/2555/oj`,
};

export const CORRUPTION_DIRECTIVE: OfficialText = {
  id: "corruption-directive",
  name: "Directive 2026/1021",
  readOn: READ_ON,
  title: "Directive (EU) 2026/1021 on combatting corruption",
  url: `${EUR_LEX}/dir/2026/1021/oj`,
};

export const WHISTLEBLOWER_DIRECTIVE: OfficialText = {
  id: "whistleblower-directive",
  name: "Directive 2019/1937",
  readOn: READ_ON,
  title: "Directive (EU) 2019/1937 on the protection of persons who report breaches of Union law",
  url: `${EUR_LEX}/dir/2019/1937/2024-12-30`,
};

export const SAFETY_DIRECTIVE: OfficialText = {
  id: "safety-directive",
  name: "Directive 89/391",
  readOn: READ_ON,
  title:
    "Directive 89/391/EEC on measures to encourage improvements in the safety and health of workers at work",
  url: `${EUR_LEX}/dir/1989/391/2008-12-11`,
};

export const SCREEN_DIRECTIVE: OfficialText = {
  id: "screen-directive",
  name: "Directive 90/270",
  readOn: READ_ON,
  title:
    "Directive 90/270/EEC on the minimum safety and health requirements for work with display screen equipment",
  url: `${EUR_LEX}/dir/1990/270/2019-07-26`,
};

export const ENISA_HYGIENE: OfficialText = {
  id: "enisa-hygiene",
  name: "ENISA, cyber hygiene",
  readOn: READ_ON,
  title: "Basic Cyber Hygiene Best Practices",
  url: `${ENISA}/topics/cyber-hygiene`,
};

export const ENISA_SMALL_COMPANIES: OfficialText = {
  id: "enisa-small-companies",
  name: "ENISA, 12 steps",
  readOn: READ_ON,
  title: "Cybersecurity guide for SMEs - 12 steps to securing your business",
  url: `${ENISA}/sites/default/files/publications/ENISA%20Cybersecurity%20guide%20for%20SMEs-online-single_page.pdf`,
};

export const FRANCE_AFA: OfficialText = {
  id: "france-afa",
  name: "France, AFA",
  readOn: READ_ON,
  title:
    "Recommandations de l’Agence française anticorruption, version du 4 décembre 2020 (article 17 de la loi Sapin II)",
  url: "https://www.agence-francaise-anticorruption.gouv.fr/files/files/Recommandations/Recommandations%20AFA.pdf",
};

export const ITALY_SAFETY: OfficialText = {
  id: "italy-safety",
  name: "Italy, D.Lgs. 81/2008",
  readOn: READ_ON,
  title: "Decreto legislativo 9 aprile 2008, n. 81, art. 37",
  url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2008-04-09;81~art37",
};

export const POLAND_SAFETY: OfficialText = {
  id: "poland-safety",
  name: "Poland, Dz.U. 2024 poz. 1327",
  readOn: READ_ON,
  title: "Rozporządzenie w sprawie szkolenia w dziedzinie bezpieczeństwa i higieny pracy",
  url: "https://api.sejm.gov.pl/eli/acts/DU/2024/1327/text.pdf",
};

export const POLAND_SCREENS: OfficialText = {
  id: "poland-screens",
  name: "Poland, Dz.U. 2025 poz. 58",
  readOn: "2026-12-24",
  title:
    "Rozporządzenie w sprawie bezpieczeństwa i higieny pracy na stanowiskach wyposażonych w monitory ekranowe",
  url: "https://api.sejm.gov.pl/eli/acts/DU/2025/58/text.pdf",
};

export const POLAND_CYBERSECURITY: OfficialText = {
  id: "poland-cybersecurity",
  name: "Poland, Dz.U. 2026 poz. 252",
  readOn: "2026-12-24",
  title:
    "Ustawa z dnia 23 stycznia 2026 r. o zmianie ustawy o krajowym systemie cyberbezpieczeństwa oraz niektórych innych ustaw",
  url: "https://api.sejm.gov.pl/eli/acts/DU/2026/252/text.pdf",
};

export const PORTUGAL_RGPC: OfficialText = {
  id: "portugal-rgpc",
  name: "Portugal, RGPC",
  readOn: READ_ON,
  title:
    "Regime geral da prevenção da corrupção, anexo ao Decreto-Lei n.º 109-E/2021, de 9 de dezembro",
  url: "https://files.diariodarepublica.pt/1s/2021/12/23701/0001900042.pdf",
};

export const AI_PROHIBITED: OfficialText = {
  id: "ai-prohibited-practices",
  name: "European Commission, banned uses of AI",
  readOn: "2026-12-24",
  title: "Commission Guidelines on prohibited artificial intelligence practices, C(2025) 5052",
  url: "https://ec.europa.eu/newsroom/dae/redirection/document/112367",
};

export const EU_112: OfficialText = {
  id: "eu-112",
  name: "112, the European emergency number",
  readOn: "2026-12-24",
  title: "European Commission: 112",
  url: "https://digital-strategy.ec.europa.eu/en/policies/112",
};
