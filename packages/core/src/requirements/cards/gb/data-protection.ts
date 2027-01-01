import { type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import { UNITED_KINGDOM } from "./places";
import { DATA_COMPLAINTS, GOV_DATA_PROTECTION, GOV_OWN_DATA, UK_GDPR } from "./texts/data";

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
      from: [gdpr("article 5(1)(f)"), gdpr("article 32(1)")],
      id: "keep-it-safe",
      words: { en: "Keeping it safe, and out of the wrong inbox" },
    },
    {
      by: "lesson",
      from: [gdpr("article 32(4)")],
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
      from: [gdpr("article 33(1)")],
      id: "breaches",
      words: { en: "Telling somebody at once when data is lost or sent to the wrong person" },
    },
    {
      by: "company",
      from: [gdpr("article 33(1)")],
      id: "report-breaches",
      todo: { en: "Know who to tell about a leak" },
      words: {
        en: "When a leak of your own customers’ or staff’s data can harm people: telling the regulator within 72 hours of finding out",
      },
    },
    {
      by: "company",
      from: [gdpr("article 24")],
      id: "data-rules",
      todo: { en: "Write your rules on data" },
      words: { en: "Your rules on data" },
    },
    {
      by: "company",
      from: [{ article: "164A", text: DATA_COMPLAINTS.id }],
      id: "data-complaints",
      todo: { en: "Open a way to complain" },
      words: {
        en: "A way to complain about how you use people’s data. Say within 30 days that you got it, and then what came of it",
      },
    },
    {
      by: "company",
      from: [gdpr("article 39(1)")],
      id: "officer",
      todo: { en: "Agree who watches over the training" },
      words: {
        en: "If you have a data protection officer: they tell staff what the law asks of them, and check that they’re trained",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "defense",
  before: [silent(UK_GDPR)],
  check: [],
  cost: [
    {
      from: [gdpr("article 83(4)"), gdpr("article 83(5)")],
      kind: "says",
      words: {
        en: "A fine. For data that wasn’t kept safe: up to £8,700,000, or 2% of what the company sells in a year worldwide if that’s more. For breaking the main rules: up to £17,500,000, or 4% if that’s more",
      },
    },
  ],
  groups: [
    {
      again: [silent(UK_GDPR)],
      first: [silent(UK_GDPR)],
      from: [gdpr("article 24"), gdpr("article 32(1)"), government("Overview")],
      holds: [silent(UK_GDPR)],
      id: "them",
      lasts: [silent(UK_GDPR)],
      starts: [silent(UK_GDPR)],
      who: { en: "Whoever works with personal data" },
    },
  ],
  id: "gb-data-protection",
  languages: ["en"],
  lessons: [
    { covers: ["what-is-personal"], picture: "id badge", title: { en: "This is personal data" } },
    {
      covers: ["only-what-is-needed", "company-instructions"],
      picture: "application form",
      title: { en: "Ask only for what you need" },
    },
    { covers: ["keep-it-safe"], picture: "envelope", title: { en: "Sent to the wrong Sarah" } },
    {
      covers: ["requests"],
      from: [{ article: "How long it should take", text: GOV_OWN_DATA.id }],
      picture: "speech bubble",
      title: { en: "“What do you hold on me?”" },
    },
    {
      covers: ["breaches", "report-breaches", "data-rules"],
      picture: "water drop",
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
  online: [silent(UK_GDPR)],
  places: UNITED_KINGDOM,
  proof: { keepFor: [silent(UK_GDPR)], keeps: [silent(UK_GDPR)] },
  subject: "customerData",
  texts: [UK_GDPR, GOV_DATA_PROTECTION, GOV_OWN_DATA, DATA_COMPLAINTS],
  who: {
    from: [gdpr("article 24"), gdpr("article 32(1)"), government("Overview")],
    words: {
      en: "Every business in the United Kingdom that keeps information about people, customers or staff. The law orders no course. It asks for measures that keep data safe and for proof of them, and training is one of the ways to do it.",
    },
  },
};
