import { type LawGroup } from "../../requirement-contract";
import { silent } from "../unsaid";
import { HAS_CIPA, TOO_SMALL_FOR_CIPA } from "./committee-size";
import { NR_TRAINING_STARTS } from "./nr-training";
import { NR_1, NR_4, NR_5 } from "./texts/work-rules";

const HOUR = 60;
const MOST_HOURS_A_DAY = 8;
const REUSED_FOR_MONTHS = 24;

const source = (article: string) => ({ article, text: NR_5.id });
const general = (article: string) => ({ article, text: NR_1.id });

const HOURS_BY_RISK_GRADE = [
  { article: "5.7.4, a", grade: 1, hours: 8 },
  { article: "5.7.4, b", grade: 2, hours: 12 },
  { article: "5.7.4, c", grade: 3, hours: 16 },
  { article: "5.7.4, d", grade: 4, hours: 20 },
];

const shared = {
  from: [
    source("5.4.1, 5.4.13, 5.7.1 e Quadro I"),
    source("5.4.13.2, 5.7.4.5, 5.8.2 e 5.8.4 e Anexo I"),
  ],
  holds: [silent(NR_5, NR_1)],
  lasts: [
    ...HOURS_BY_RISK_GRADE.map(({ article, grade, hours }) => ({
      for: { riskGrade: { max: grade, min: grade } },
      from: [source(article), source("5.7.4.1")],
      kind: "says" as const,
      minutes: hours * HOUR,
      mostPerDay: MOST_HOURS_A_DAY * HOUR,
    })),
    { kind: "notRead" },
  ],
  starts: NR_TRAINING_STARTS,
} satisfies Partial<LawGroup>;

const BEFORE_THE_SEAT = {
  countedFrom: "newRole",
  from: [source("5.7.1")],
  kind: "says",
  limits: [{ days: 0 }],
} satisfies LawGroup["first"][number];

export const CIPA_GROUPS: LawGroup[] = [
  {
    ...shared,
    again: [
      {
        from: [source("5.4.6, 5.7.1 e 5.7.3"), general("1.7.6.1.1")],
        kind: "says",
        months: REUSED_FOR_MONTHS,
        words: {
          en: "Before each new term, which lasts a year. A training less than 2 years old, from the same company, can be reused, and its own date keeps counting.",
          pt: "Antes de cada novo mandato, que dura um ano. Um treinamento feito há menos de 2 anos, na mesma empresa, pode ser aproveitado, e continua valendo a data dele.",
        },
      },
    ],
    first: [
      {
        countedFrom: "newRole",
        for: { is: { isFirstCipa: true } },
        from: [source("5.7.1.1")],
        kind: "says",
        limits: [{ days: 30 }],
        words: {
          en: "Counted from the day its members take their seats.",
          pt: "Contados a partir da posse.",
        },
      },
      {
        ...BEFORE_THE_SEAT,
        from: [...BEFORE_THE_SEAT.from, source("5.6.7.5")],
        words: {
          en: "Whoever is elected in the middle of a term, in an extra election, has up to 30 days after taking their seat.",
          pt: "Quem entra no meio do mandato, por eleição extraordinária, tem até 30 dias depois da posse.",
        },
      },
    ],
    id: "members",
    reaches: HAS_CIPA,
    who: { en: "CIPA members, alternates too", pt: "Quem é da CIPA, suplentes também" },
  },
  {
    ...shared,
    again: [
      {
        from: [source("5.4.14, 5.7.1 e 5.7.3"), general("1.7.6.1.1")],
        kind: "says",
        months: REUSED_FOR_MONTHS,
        words: {
          en: "Somebody is named each year, and trained before starting. A training less than 2 years old, from the same company, can be reused, and its own date keeps counting.",
          pt: "A nomeação é feita todo ano, e o treinamento vem antes de começar. Um feito há menos de 2 anos, na mesma empresa, pode ser aproveitado, e continua valendo a data dele.",
        },
      },
    ],
    except: [
      {
        // A SESMT starts at 50 people, so nobody with fewer is asked about one.
        for: { count: { min: 50, of: "company" }, is: { servedBySesmt: true } },
        from: [source("5.4.13 e 5.4.13.1"), { article: "Quadro II", text: NR_4.id }],
        words: {
          en: "Where a safety team (SESMT) looks after the workplace, it does this job.",
          pt: "Onde um SESMT atende o local, é ele que faz esse papel.",
        },
      },
    ],
    first: [BEFORE_THE_SEAT],
    from: [source("5.4.13 e 5.4.13.1"), ...shared.from],
    id: "representative",
    reaches: [{ is: { hasNr5Representative: true } }, ...TOO_SMALL_FOR_CIPA],
    who: {
      en: "The NR-5 representative, where there’s no CIPA",
      pt: "O representante da NR-5, onde não há CIPA",
    },
  },
];
