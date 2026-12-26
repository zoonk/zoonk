import { type Requirement } from "../../requirement-contract";
import { UNITED_KINGDOM } from "./places";
import { GOV_REPORT_SCAMS, NCSC_ONLINE, NCSC_SPOT_SCAMS, NCSC_TRAINING, UK_GDPR } from "./texts";

const scams = (article: string) => ({ article, text: NCSC_SPOT_SCAMS.id });
const online = (article: string) => ({ article, text: NCSC_ONLINE.id });
const training = (article: string) => ({ article, text: NCSC_TRAINING.id });

const SMALL_CHUNKS = training("Tailor cyber security training to address your needs");

export const gbPhishing: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [scams("How to spot scam messages or calls")],
      id: "spot",
      words: { en: "The signs of a scam: a boss, a rush, a fear, a bargain" },
    },
    {
      by: "lesson",
      from: [scams("How to check if a message is genuine")],
      id: "check",
      words: { en: "Checking through the official site, never through the message" },
    },
    {
      by: "lesson",
      from: [scams("Recognising online scams")],
      id: "new-tricks",
      words: { en: "QR codes in emails, calls and messages that look perfect" },
    },
    {
      by: "lesson",
      from: [online("5 essential actions to take today")],
      id: "sign-in",
      words: { en: "Passkeys, strong passwords and a second step" },
    },
    {
      by: "lesson",
      from: [training("Build effective dialogue with your staff")],
      id: "report",
      words: { en: "Reporting it early, with nobody blamed for a mistake" },
    },
    {
      by: "company",
      from: [training("Build effective dialogue with your staff")],
      id: "place-to-report",
      keptAs: "part",
      todo: { en: "Give people a place to report" },
      words: { en: "A place to report that everybody knows and feels safe using" },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "goodPractice",
  before: [{ kind: "notRead" }],
  check: [],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ from: [SMALL_CHUNKS], kind: "says", months: "companySets" }],
      first: [{ kind: "silent", read: [NCSC_SPOT_SCAMS.id] }],
      from: [training("What should you do?"), { article: "article 32", text: UK_GDPR.id }],
      holds: [{ kind: "notRead" }],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "silent", read: [NCSC_SPOT_SCAMS.id] }],
      reaches: [],
      starts: [{ kind: "notRead" }],
      who: { en: "Everybody, senior leaders too" },
    },
  ],
  id: "gb-phishing",
  languages: ["en"],
  lessons: [
    { covers: ["spot"], title: { en: "The message in a hurry" } },
    { covers: ["check", "new-tricks"], title: { en: "Before you click or pay" } },
    { covers: ["sign-in"], title: { en: "Sign-ins nobody can steal" } },
    {
      covers: ["report", "place-to-report"],
      from: [{ article: "7726 and 0300 123 2040", text: GOV_REPORT_SCAMS.id }],
      title: { en: "Clicked? Tell us now" },
    },
  ],
  name: { en: "Phishing and passwords" },
  needs: [
    { id: "reportingChannel", words: { en: "Who to tell about a strange message or a click" } },
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [SMALL_CHUNKS],
      kind: "says",
      words: {
        en: "Yes. The national cyber agency suggests small, frequent pieces over an hour once a year.",
      },
    },
  ],
  places: UNITED_KINGDOM,
  proof: {
    keepFor: [{ kind: "silent", read: [NCSC_SPOT_SCAMS.id] }],
    keeps: [{ kind: "silent", read: [NCSC_SPOT_SCAMS.id] }],
  },
  subject: "phishing",
  texts: [NCSC_SPOT_SCAMS, NCSC_ONLINE, NCSC_TRAINING, UK_GDPR, GOV_REPORT_SCAMS],
  who: {
    from: [training("What should you do?"), { article: "article 32", text: UK_GDPR.id }],
    words: {
      en: "We found no law that orders this training for every company. Data protection law does ask every business to keep the personal data it holds safe.",
    },
  },
};
