import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import {
  NR_CERTIFICATE,
  NR_COST,
  NR_COST_TEXTS,
  NR_TECHNICAL_LEAD,
  NR_TECHNICAL_LEAD_FIRST,
} from "./nr-training";
import { NR_20 } from "./texts/work-places";
import { NR_1 } from "./texts/work-rules";

const HOUR = 60;
const SHORTEST_HOURS = 4;
const FIRST_COURSE_HOURS = 3;

const source = (article: string) => ({ article, text: NR_20.id });
const HOURS = [source("anexo I, tabela 1")];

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
      en: "Up to 30 days after a big change there, 45 after a serious burn and 90 after a death",
      pt: "Em até 30 dias depois de uma mudança importante, 45 depois de uma queimadura grave e 90 depois de uma morte",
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
] satisfies LawGroup["starts"];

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
    lasts: [
      { from: HOURS, kind: "says", minutes: hours * HOUR, round: "first" },
      {
        from: [source("anexo I, tabela 2")],
        kind: "says",
        minutes: SHORTEST_HOURS * HOUR,
        round: "again",
      },
    ],
    reaches: [{ does: ["fuel"], is: { keepsMuchFuel: true, ...(isBig && { bigFuelSite: true }) } }],
    starts: STARTS,
    who,
  };
}

const THREE_YEARS = 36;
const TWO_YEARS = 24;
const A_YEAR = 12;

const TEACHER = {
  en: "An instructor who can show they know the subject",
  pt: "Instrutor com proficiência no assunto",
};

export const brFuel: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [source("20.12.2 e 20.12.3.1"), source("20.12.10")],
      id: "course",
      who: TEACHER,
      words: {
        en: "What catches fire, how to stay safe and what to do in an emergency, with practice on the fire equipment there",
        pt: "O que pega fogo, como se proteger e o que fazer numa emergência, com prática nos equipamentos contra incêndio do local",
      },
    },
    {
      by: "person",
      for: { groups: ["benzene"] },
      from: [source("anexo IV, 5.1.1")],
      id: "benzene",
      who: TEACHER,
      words: {
        en: "The dangers of benzene in gasoline: how it gets into the body, the signs of poisoning and how to avoid it",
        pt: "Os perigos do benzeno da gasolina: como entra no corpo, os sinais de intoxicação e como evitar",
      },
    },
    {
      by: "lesson",
      from: [source("20.12.4")],
      id: "others",
      words: {
        en: "For whoever never goes into that area: the risks and what to do in an emergency",
        pt: "Para quem não entra nessa área: os riscos e o que fazer numa emergência",
      },
    },
    {
      by: "company",
      from: [source("20.12.1")],
      id: "paid",
      todo: { en: "Give the course in paid hours", pt: "Dar o curso no horário de trabalho" },
      words: {
        en: "The course paid by the company, in working hours",
        pt: "Curso pago pela empresa e no horário de trabalho",
      },
    },
    {
      by: "company",
      from: [source("20.12.15")],
      id: "who-has-what",
      keptAs: "record",
      todo: { en: "Know which course each person took", pt: "Saber qual curso cada pessoa fez" },
      words: {
        en: "A way to see which course each person took",
        pt: "Um jeito de ver qual curso cada pessoa fez",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [NR_TECHNICAL_LEAD_FIRST],
  check: [
    {
      from: [source("20.12.13")],
      mark: null,
      words: {
        en: "A test. Only whoever passes gets the certificate.",
        pt: "Uma avaliação. Só recebe o certificado quem é aprovado.",
      },
    },
  ],
  cost: NR_COST,
  groups: [
    describeCourse({
      hours: 12,
      id: "operation",
      isBig: false,
      months: THREE_YEARS,
      who: {
        en: "Whoever runs or maintains a gas station or a storage area (class I)",
        pt: "Quem opera ou faz manutenção em posto ou depósito de classe I",
      },
    }),
    {
      ...describeCourse({
        hours: SHORTEST_HOURS,
        id: "benzene",
        isBig: false,
        months: TWO_YEARS,
        who: {
          en: "At a gas station, whoever handles gasoline: the benzene training",
          pt: "No posto, quem lida com gasolina: o treinamento sobre benzeno",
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
    },
    {
      ...describeCourse({
        hours: SHORTEST_HOURS,
        id: "small-places",
        isBig: false,
        months: THREE_YEARS,
        who: {
          en: "In a place with 1 to 2 tons of gas or 1 to 10 m³ of fuel: at least 3 people who handle it",
          pt: "Onde há de 1 a 2 toneladas de gás ou de 1 a 10 m³ de combustível: pelo menos 3 pessoas que lidam com ele",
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
      starts: STARTS,
      who: {
        en: "Whoever goes into the area and doesn’t touch the fuel",
        pt: "Quem entra na área e não lida com o combustível",
      },
    },
    describeCourse({
      hours: 14,
      id: "larger-maintenance",
      isBig: true,
      months: TWO_YEARS,
      who: {
        en: "Whoever maintains or inspects a larger site (class II or III)",
        pt: "Quem faz manutenção ou inspeção numa instalação maior (classe II ou III)",
      },
    }),
    describeCourse({
      hours: 20,
      id: "class-2",
      isBig: true,
      months: TWO_YEARS,
      who: {
        en: "Whoever runs a larger site (class II)",
        pt: "Quem opera uma instalação maior (classe II)",
      },
    }),
    describeCourse({
      hours: 32,
      id: "class-3",
      isBig: true,
      months: A_YEAR,
      who: {
        en: "Whoever runs one of the largest (class III)",
        pt: "Quem opera uma das maiores instalações (classe III)",
      },
    }),
  ],
  id: "br-fuel",
  languages: ["pt"],
  name: { en: "NR-20: Fuel and gas", pt: "NR-20: Combustíveis e gás" },
  needs: [NR_TECHNICAL_LEAD],
  online: [
    {
      from: [source("20.12.2 e 20.12.3.1"), { article: "1.7.9.1", text: NR_1.id }],
      kind: "says",
      words: {
        en: "Only the theory, and the short course for whoever just goes in. Practice has to be in person.",
        pt: "Só a teoria, e o curso de iniciação de quem apenas entra na área. A prática tem que ser presencial.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: { keepFor: [silent(NR_20, NR_1)], keeps: [NR_CERTIFICATE] },
  subject: "fuel",
  texts: [NR_20, NR_1, ...NR_COST_TEXTS],
  who: {
    from: [source("20.4.1, tabela 1"), source("anexo II, 1 e 1.1"), source("anexo II, 2 e 2.1")],
    words: {
      en: "Gas stations, and places that keep more than 1 ton of flammable gas or 1 m³ (1,000 liters) of fuel. A shop that only sells closed containers of up to 20 liters trains fewer people, by a table.",
      pt: "Postos, e lugares que guardam mais de 1 tonelada de gás inflamável ou 1 m³ (mil litros) de combustível. Loja que só vende recipiente fechado de até 20 litros treina menos gente, por uma tabela.",
    },
  },
});
