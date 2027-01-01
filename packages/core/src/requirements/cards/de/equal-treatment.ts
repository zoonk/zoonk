import { type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import { AGG, AGG_REFORM, ARBGG_61B, HILFETELEFON, STGB_184I } from "./texts";

const source = (article: string) => ({ article, text: AGG.id });

const TRAINING = source("§ 12 Abs. 2");

export const deEqualTreatment: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [TRAINING, source("§§ 1, 7 Abs. 1")],
      id: "reasons",
      words: {
        de: "Aus welchen Gründen niemand benachteiligt werden darf",
        en: "The reasons nobody may be treated worse for",
      },
    },
    {
      by: "lesson",
      from: [TRAINING, source("§ 3 Abs. 1, 2 und 5")],
      id: "direct-and-hidden",
      words: {
        de: "Offene und versteckte Benachteiligung, auch wenn jemand sie anordnet",
        en: "Open and hidden discrimination, even when somebody orders it",
      },
    },
    {
      by: "lesson",
      from: [TRAINING, source("§ 3 Abs. 3")],
      id: "harassment",
      words: { de: "Was Belästigung ist", en: "What harassment is" },
    },
    {
      by: "lesson",
      from: [TRAINING, source("§ 3 Abs. 4")],
      id: "sexual-harassment",
      words: {
        de: "Was sexuelle Belästigung ist, auch durch Worte und Bilder",
        en: "What sexual harassment is, words and pictures included",
      },
    },
    {
      by: "lesson",
      from: [TRAINING, source("§ 2 Abs. 1 Nr. 1, § 6 Abs. 1 und § 11")],
      id: "job-applicants",
      words: {
        de: "Fair bei Stellenanzeigen und Bewerbungen",
        en: "Fairness in job ads and applications",
      },
    },
    {
      by: "lesson",
      from: [source("§ 12 Abs. 5"), source("§§ 13 bis 16")],
      id: "your-rights",
      words: {
        de: "Deine Rechte: dich beschweren, Schutz bekommen, Entschädigung verlangen, ohne Nachteile dafür",
        en: "Your rights: complain, be protected, ask for compensation, and not be punished for it",
      },
    },
    {
      by: "company",
      from: [source("§ 12 Abs. 1"), TRAINING],
      id: "protect",
      todo: {
        de: "Allen klarmachen, dass Benachteiligung verboten ist",
        en: "Make clear to everybody that discrimination is forbidden",
      },
      words: {
        de: "Vor Benachteiligung schützen, auch vorbeugend, und alle darauf hinweisen, dass sie verboten ist. Eine Schulung ist ein Weg dafür, nicht der einzige",
        en: "Protecting people from discrimination before it happens, and telling everybody it’s forbidden. Training is one way to do that, and not the only one",
      },
    },
    {
      by: "company",
      from: [source("§ 12 Abs. 3 und 4")],
      id: "act",
      todo: { de: "Eingreifen, wenn jemand benachteiligt wird", en: "Step in when it happens" },
      words: {
        de: "Eingreifen, wenn jemand benachteiligt wird, auch durch Kundschaft",
        en: "Stepping in when somebody is discriminated against, by customers too",
      },
    },
    {
      by: "company",
      from: [source("§ 13 Abs. 1")],
      id: "complaints",
      todo: { de: "Eine Beschwerdestelle einrichten", en: "Open a place for complaints" },
      words: {
        de: "Eine Stelle für Beschwerden, die jede prüft und das Ergebnis mitteilt",
        en: "A place for complaints that looks into each one and shares the result",
      },
    },
    {
      by: "company",
      from: [source("§ 12 Abs. 5")],
      id: "notice-board",
      todo: {
        de: "AGG, § 61b ArbGG und Beschwerdestelle sichtbar aushängen",
        en: "Put up the AGG, § 61b ArbGG and your place for complaints",
      },
      words: {
        de: "Das AGG, § 61b des Arbeitsgerichtsgesetzes und die Beschwerdestelle dort bekannt machen, wo alle es sehen, am Brett oder im Intranet",
        en: "The AGG, § 61b of the labor courts act (ArbGG) and the place for complaints, where everybody sees them, on a board or on the intranet",
      },
    },
  ],
  asksMore: silent(AGG),
  basis: "law",
  before: [silent(AGG)],
  check: [],
  coming: [
    {
      from: [{ article: "Was sich konkret ändert", text: AGG_REFORM.id }],
      words: {
        de: "Das AGG wird geändert: vier statt zwei Monate, um Ansprüche geltend zu machen. Der Bundestag hat die Reform im Dezember 2026 beschlossen. Der Bundesrat fehlt noch, und einen Starttermin gibt es noch nicht.",
        en: "Germany is changing this law: 4 months to claim instead of 2. The Bundestag passed the reform in December 2026. The Bundesrat still has to vote, and there’s no day yet for when it starts.",
      },
    },
  ],
  cost: [
    {
      from: [source("§ 15 Abs. 1 und 2")],
      kind: "says",
      words: {
        de: "Schadensersatz, wenn die Firma die Benachteiligung zu vertreten hat, und eine angemessene Entschädigung in Geld. Eine geeignete Schulung zählt dabei zu euren Gunsten.",
        en: "Damages, unless the company isn’t at fault, and fair compensation in money. Suitable training counts in your favor.",
      },
    },
  ],
  groups: [
    {
      again: [silent(AGG)],
      first: [silent(AGG)],
      from: [TRAINING, source("§ 6 Abs. 1 und 2")],
      holds: [silent(AGG)],
      id: "everybody",
      isEveryone: true,
      lasts: [silent(AGG)],
      starts: [silent(AGG)],
      who: {
        de: "Alle, auch Auszubildende, in einer Schulung oder auf anderem geeigneten Weg",
        en: "Everybody, trainees included, in training or another suitable way",
      },
    },
  ],
  id: "de-equal-treatment",
  languages: ["de"],
  lessons: [
    {
      covers: ["reasons"],
      picture: "fingerprint",
      title: { de: "Was keine Rolle spielen darf", en: "What must never matter" },
    },
    {
      covers: ["direct-and-hidden"],
      picture: "balance scale",
      title: { de: "Die Regel, die nur fair aussieht", en: "The rule that only looks fair" },
    },
    {
      covers: ["harassment"],
      picture: "speech bubble",
      title: { de: "Wenn der Spaß aufhört", en: "When it stops being fun" },
    },
    {
      covers: ["sexual-harassment"],
      from: [
        { article: "Abs. 1", text: STGB_184I.id },
        { article: "116 016", text: HILFETELEFON.id },
      ],
      picture: "hand",
      title: { de: "Sexuelle Belästigung", en: "Sexual harassment" },
    },
    {
      covers: ["job-applicants"],
      picture: "application form",
      title: { de: "Fair einstellen", en: "Hiring fairly" },
    },
    {
      covers: ["your-rights", "protect", "act", "complaints", "notice-board"],
      from: [{ article: "Abs. 1, drei Monate", text: ARBGG_61B.id }],
      picture: "megaphone",
      title: { de: "So beschwerst du dich hier", en: "How to complain here" },
    },
  ],
  name: { de: "Gleichbehandlung im Betrieb", en: "Equal treatment at work" },
  needs: [
    {
      id: "reportingChannel",
      words: {
        de: "Wo man sich beschwert, und wer die Beschwerde prüft",
        en: "Where to complain, and who looks into it",
      },
    },
    {
      id: "contacts",
      words: {
        de: "Zwei Personen, an die sich alle wenden können",
        en: "Two people anybody can turn to",
      },
    },
    {
      id: "policy",
      isOptional: true,
      words: {
        de: "Eure Regeln für ein faires Miteinander, falls ihr welche habt",
        en: "Your rules on fair treatment, if you have them",
      },
    },
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [TRAINING],
      kind: "says",
      words: {
        de: "Ja. Das Gesetz lässt den Weg offen, solange er geeignet ist.",
        en: "Yes. The law leaves the way open, as long as it’s suitable.",
      },
    },
  ],
  places: [{ country: "DE" }],
  proof: { keepFor: [silent(AGG)], keeps: [silent(AGG)] },
  subject: "equalTreatment",
  texts: [AGG, STGB_184I, HILFETELEFON, ARBGG_61B, AGG_REFORM],
  who: {
    from: [TRAINING, source("§ 6 Abs. 1 und 2")],
    words: {
      de: "Jeder Betrieb, egal wie groß. Er muss vor Benachteiligung schützen und soll alle darauf hinweisen, dass sie verboten ist. Einen Kurs schreibt das Gesetz nicht vor. Eine geeignete Schulung rechnet es dem Betrieb an.",
      en: "Every company, of any size. It has to protect people from discrimination, and should tell everybody it’s forbidden. The law doesn’t order a course. It counts suitable training in the company’s favor.",
    },
  },
};
