import { type LawGroup } from "../../requirement-contract";
import { silent } from "../unsaid";
import { NR_TRAINING_STARTS } from "./nr-training";
import { NR_20 } from "./texts/work-places";
import { NR_1 } from "./texts/work-rules";

const HOUR = 60;
const SHORTEST_HOURS = 4;
const FIRST_COURSE_HOURS = 3;
const LARGER_HOURS = 14;

const source = (article: string) => ({ article, text: NR_20.id });
const HOURS = [source("anexo I, tabela 1")];

/** Class II's hours, with class III's in the words: one group, since nobody is asked which of the two they are. */
const LARGER_LASTS = {
  from: HOURS,
  kind: "says",
  minutes: LARGER_HOURS * HOUR,
  round: "first",
  words: { en: "In class III, 16 hours.", pt: "Na classe III, 16 horas." },
} satisfies LawGroup["lasts"][number];

const FIRST = [
  {
    countedFrom: "newRole",
    from: [{ article: "1.7.1.2.1", text: NR_1.id }],
    kind: "says",
    limits: [{ days: 0 }],
  },
] satisfies LawGroup["first"];

const STARTS = [
  {
    from: [source("20.12.9.1")],
    kind: "says",
    words: {
      en: "Up to 30 days after a big change there, 45 after an explosion or a serious burn puts somebody in hospital, and 90 after a worker’s death",
      pt: "Em até 30 dias depois de uma mudança importante, 45 depois de uma explosão ou queimadura grave que leve alguém a ser internado, e 90 depois da morte de um trabalhador",
    },
  },
  {
    from: [source("20.12.9.1")],
    kind: "says",
    words: {
      en: "When past accidents show it’s needed",
      pt: "Quando os acidentes que já aconteceram mostrarem que é preciso",
    },
  },
  ...NR_TRAINING_STARTS.slice(2),
] satisfies LawGroup["starts"];

const SHORT_UPDATE = {
  from: [source("anexo I, tabela 2")],
  kind: "says",
  minutes: SHORTEST_HOURS * HOUR,
  round: "again",
} satisfies LawGroup["lasts"][number];

/** One of the courses of annex I. How often it comes back is by the course, and never one number for all. */
function describeCourse({
  hours,
  id,
  isBig,
  months,
  who,
}: Pick<LawGroup, "id" | "who"> & { hours: number; isBig: boolean; months: number }): LawGroup {
  return {
    again: [
      {
        from: [source("20.12.9 e anexo I, tabela 2"), source("anexo I, tabela 2")],
        kind: "says",
        months,
      },
    ],
    first: FIRST,
    from: [source("20.12.2 e 20.12.3.1"), ...HOURS],
    holds: [silent(NR_20, NR_1)],
    id,
    lasts: [{ from: HOURS, kind: "says", minutes: hours * HOUR, round: "first" }, SHORT_UPDATE],
    reaches: [{ does: ["fuel"], is: { keepsMuchFuel: true, ...(isBig && { bigFuelSite: true }) } }],
    starts: STARTS,
    who,
  };
}

const THREE_YEARS = 36;
const TWO_YEARS = 24;
const A_YEAR = 12;

export const FUEL_GROUPS: LawGroup[] = [
  describeCourse({
    hours: 12,
    id: "operation",
    isBig: false,
    months: THREE_YEARS,
    who: {
      en: "Whoever runs, maintains or inspects a gas station or a storage area of class I, and whoever answers its emergencies",
      pt: "Quem opera, inspeciona, faz manutenção ou atende emergências em posto ou depósito de classe I",
    },
  }),
  {
    ...describeCourse({
      hours: SHORTEST_HOURS,
      id: "benzene",
      isBig: false,
      months: TWO_YEARS,
      who: {
        en: "At a gas station, whoever can be exposed to the benzene in gasoline, maintenance too",
        pt: "No posto, quem pode ficar exposto ao benzeno da gasolina, manutenção também",
      },
    }),
    again: [{ from: [source("anexo IV, 5.2")], kind: "says", months: TWO_YEARS }],
    from: [source("anexo IV, 2.1 e 5.1")],
    lasts: [
      {
        from: [source("anexo IV, 2.1 e 5.1"), source("anexo IV, 5.2")],
        kind: "says",
        minutes: SHORTEST_HOURS * HOUR,
      },
    ],
    starts: NR_TRAINING_STARTS,
  },
  {
    ...describeCourse({
      hours: SHORTEST_HOURS,
      id: "short-jobs",
      isBig: false,
      months: THREE_YEARS,
      who: {
        en: "Whoever does one short job there",
        pt: "Quem faz ali um serviço específico e de curta duração",
      },
    }),
    lasts: [
      {
        from: HOURS,
        kind: "says",
        minutes: SHORTEST_HOURS * HOUR,
        round: "first",
        words: {
          en: "In a larger site, class II or III, it’s longer.",
          pt: "Numa instalação maior, de classe II ou III, são mais horas.",
        },
      },
      SHORT_UPDATE,
    ],
  },
  {
    ...describeCourse({
      hours: SHORTEST_HOURS,
      id: "small-places",
      isBig: false,
      months: THREE_YEARS,
      who: {
        en: "In a place with 1 to 2 tons of gas or 1 to 10 m³ of fuel, other than a shop of closed containers: at least 3 people who handle it",
        pt: "Onde há de 1 a 2 toneladas de gás ou de 1 a 10 m³ de combustível, fora as lojas de recipiente fechado: pelo menos 3 pessoas que lidam com ele",
      },
    }),
    from: [source("anexo II, 1 e 1.1"), source("anexo II, 2 e 2.1")],
  },
  {
    again: [silent(NR_20)],
    first: FIRST,
    from: [source("20.12.5")],
    holds: [silent(NR_20, NR_1)],
    id: "passers-by",
    lasts: [{ from: [source("anexo I, a")], kind: "says", minutes: FIRST_COURSE_HOURS * HOUR }],
    reaches: [{ does: ["fuel"], is: { keepsMuchFuel: true } }],
    starts: NR_TRAINING_STARTS,
    who: {
      en: "Whoever goes into the area and doesn’t touch the fuel",
      pt: "Quem entra na área e não lida com o combustível",
    },
  },
  {
    ...describeCourse({
      hours: LARGER_HOURS,
      id: "larger-maintenance",
      isBig: true,
      months: TWO_YEARS,
      who: {
        en: "Whoever maintains or inspects a larger site (class II or III)",
        pt: "Quem faz manutenção ou inspeção numa instalação maior (classe II ou III)",
      },
    }),
    lasts: [LARGER_LASTS, SHORT_UPDATE],
  },

  describeCourse({
    hours: 20,
    id: "class-2",
    isBig: true,
    months: TWO_YEARS,
    who: {
      en: "Whoever runs a larger site or answers its emergencies (class II)",
      pt: "Quem opera uma instalação maior ou atende emergências nela (classe II)",
    },
  }),
  describeCourse({
    hours: 32,
    id: "class-3",
    isBig: true,
    months: A_YEAR,
    who: {
      en: "Whoever runs one of the largest or answers its emergencies (class III)",
      pt: "Quem opera uma das maiores instalações ou atende emergências nela (classe III)",
    },
  }),
];
