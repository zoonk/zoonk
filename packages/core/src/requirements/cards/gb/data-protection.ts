import { type Requirement } from "../../requirement-contract";
import { UNITED_KINGDOM } from "./places";
import { DATA_ACT_2025, GOV_DATA_PROTECTION, GOV_OWN_DATA, UK_GDPR } from "./texts";

const gdpr = (article: string) => ({ article, text: UK_GDPR.id });
const government = (article: string) => ({ article, text: GOV_DATA_PROTECTION.id });

export const gbDataProtection: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [government("Overview"), gdpr("article 5(1)")],
      id: "what-is-personal",
      words: { en: "What personal data is, and the rules for using it" },
    },
    {
      by: "lesson",
      from: [gdpr("article 5(1)(b), (c) and (e)")],
      id: "only-what-is-needed",
      words: { en: "Asking only for what you need, using it for that, and not keeping it longer" },
    },
    {
      by: "lesson",
      from: [gdpr("article 5(1)(f)"), gdpr("article 32(1) and (2)")],
      id: "keep-it-safe",
      words: { en: "Keeping it safe, and out of the wrong inbox" },
    },
    {
      by: "lesson",
      from: [gdpr("articles 29 and 32(4)")],
      id: "company-instructions",
      words: { en: "Using it only the way your company tells you to" },
    },
    {
      by: "lesson",
      from: [gdpr("article 15"), government("What you have to do")],
      id: "requests",
      words: { en: "Knowing when somebody is asking for their own data, and who to pass it to" },
    },
    {
      by: "lesson",
      from: [gdpr("article 33")],
      id: "breaches",
      words: { en: "Telling somebody at once when data is lost or sent to the wrong person" },
    },
    {
      by: "company",
      from: [gdpr("article 33(1)")],
      id: "report-breaches",
      todo: { en: "Know who to tell about a leak" },
      words: { en: "Telling the regulator within 72 hours when a leak can harm people" },
    },
    {
      by: "company",
      from: [gdpr("articles 5(2) and 24"), government("What you have to do")],
      id: "data-rules",
      todo: { en: "Write your rules on data" },
      words: { en: "Your rules on data, and telling the regulator how you use it" },
    },
    {
      by: "company",
      from: [{ article: "7. Responding to Complaints", text: DATA_ACT_2025.id }],
      id: "data-complaints",
      todo: { en: "Open a way to complain" },
      words: {
        en: "A way to complain about how you use people’s data, and telling them what came of it",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "defense",
  before: [{ kind: "notRead" }],
  check: [],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "silent", read: [UK_GDPR.id] }],
      first: [{ kind: "silent", read: [UK_GDPR.id] }],
      from: [gdpr("articles 5(2), 24 and 32"), government("Overview")],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "silent", read: [UK_GDPR.id] }],
      reaches: [],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever works with personal data" },
    },
  ],
  id: "gb-data-protection",
  languages: ["en"],
  lessons: [
    { covers: ["what-is-personal"], title: { en: "This is personal data" } },
    {
      covers: ["only-what-is-needed", "company-instructions"],
      title: { en: "Ask only for what you need" },
    },
    { covers: ["keep-it-safe"], title: { en: "Sent to the wrong Sarah" } },
    {
      covers: ["requests"],
      from: [{ article: "How long it should take", text: GOV_OWN_DATA.id }],
      title: { en: "“What do you hold on me?”" },
    },
    {
      covers: ["breaches", "report-breaches", "data-rules"],
      title: { en: "Something got out: tell us now" },
    },
  ],
  name: { en: "Data protection" },
  needs: [
    { id: "policy", words: { en: "Your rules on personal data" } },
    { id: "dataOfficer", words: { en: "Who’s in charge of data protection" } },
    { id: "contacts", words: { en: "Who to tell about a leak or a request" } },
  ],
  notice: [],
  offeredIn: [],
  online: [{ kind: "silent", read: [UK_GDPR.id] }],
  orderedFor: [
    {
      for: { is: { hasDataOfficer: true } },
      from: [gdpr("article 39(1)(a) and (b)")],
      words: {
        en: "Companies with a data protection officer: that person informs staff who work with data, and watches over their training",
      },
    },
  ],
  places: UNITED_KINGDOM,
  proof: {
    keepFor: [{ kind: "silent", read: [UK_GDPR.id] }],
    keeps: [{ kind: "silent", read: [UK_GDPR.id] }],
  },
  subject: "customerData",
  texts: [UK_GDPR, GOV_DATA_PROTECTION, GOV_OWN_DATA, DATA_ACT_2025],
  who: {
    from: [gdpr("articles 5(2), 24 and 32"), government("Overview")],
    words: {
      en: "Every business in the United Kingdom that keeps information about people, customers or staff. The law asks for measures that keep data safe and for proof of them, and training is one of the ways to do it.",
    },
  },
};
