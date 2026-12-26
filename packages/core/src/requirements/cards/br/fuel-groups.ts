import { type LawGroup } from "../../requirement-contract";
import { silent } from "../unsaid";
import { NR_TRAINING_STARTS } from "./nr-training";
import { NR_20 } from "./texts/work-places";
import { NR_1 } from "./texts/work-rules";

const HOUR = 60;
const FIRST_COURSE_HOURS = 3;
const SHORTEST_HOURS = 4;
const OPERATION_HOURS = 12;
const TWO_YEARS = 24;
const THREE_YEARS = 36;

const source = (article: string) => ({ article, text: NR_20.id });
const HOURS = [source("anexo I, tabela 1")];
const UPDATES = [source("20.12.9 e anexo I, tabela 2"), source("anexo I, tabela 2")];

const shared = {
  first: [
    {
      countedFrom: "newRole",
      from: [{ article: "1.7.1.2.1", text: NR_1.id }],
      kind: "says",
      limits: [{ days: 0 }],
    },
  ],
  holds: [silent(NR_20, NR_1)],
  starts: NR_TRAINING_STARTS,
} satisfies Partial<LawGroup>;

/** What brings an update of annex I back. The benzene training and the one for whoever just goes in have none. */
const UPDATE_STARTS = [
  {
    from: [source("20.12.9.1")],
    kind: "says",
    words: {
      en: "Within 30 days of a big change, 45 of an explosion or serious burn that puts somebody in hospital, 90 of a worker’s death, or when accidents call for it",
      pt: "Em até 30 dias depois de uma mudança importante, 45 depois de uma explosão ou queimadura grave com internação, 90 depois da morte de um trabalhador, ou quando o histórico de acidentes pedir",
    },
  },
  ...NR_TRAINING_STARTS.slice(2),
] satisfies LawGroup["starts"];

const UPDATE = {
  from: [source("anexo I, tabela 2")],
  kind: "says",
  minutes: SHORTEST_HOURS * HOUR,
  round: "again",
} satisfies LawGroup["lasts"][number];

/** A plant, a store and a small tank each have a table of their own, by what the place does and then by what it keeps. */
const ELSEWHERE = {
  for: { schedules: ["other-place"] },
  kind: "says" as const,
  words: { en: "By Annexes I and II.", pt: "Pelos anexos I e II." },
};

const HOURS_ELSEWHERE = {
  ...ELSEWHERE,
  from: [...HOURS, source("anexo II, 1 e 1.1"), source("anexo II, 2 e 2.1")],
  minutes: "inWords",
} satisfies LawGroup["lasts"][number];

const UPDATES_ELSEWHERE = {
  ...ELSEWHERE,
  from: UPDATES,
  months: "inWords",
} satisfies LawGroup["again"][number];

export const FUEL_GROUPS: LawGroup[] = [
  {
    ...shared,
    again: [UPDATES_ELSEWHERE, { from: UPDATES, kind: "says", months: THREE_YEARS }],
    from: [source("20.12.2 e 20.12.3.1"), ...HOURS],
    id: "operation",
    lasts: [
      HOURS_ELSEWHERE,
      { from: HOURS, kind: "says", minutes: OPERATION_HOURS * HOUR, round: "first" },
      UPDATE,
    ],
    starts: UPDATE_STARTS,
    who: {
      en: "Whoever runs, maintains or inspects the place, or answers its emergencies",
      pt: "Quem opera, faz manutenção, inspeciona ou atende emergências",
    },
  },
  {
    ...shared,
    again: [{ from: [source("anexo IV, 5.2")], kind: "says", months: TWO_YEARS }],
    from: [source("anexo IV, 2.1 e 5.1")],
    id: "benzene",
    lasts: [
      {
        from: [source("anexo IV, 2.1 e 5.1"), source("anexo IV, 5.2")],
        kind: "says",
        minutes: SHORTEST_HOURS * HOUR,
      },
    ],
    who: {
      en: "At a gas station, whoever can be exposed to gasoline’s benzene, maintenance too",
      pt: "No posto, quem pode ficar exposto ao benzeno da gasolina, manutenção também",
    },
  },
  {
    ...shared,
    again: [UPDATES_ELSEWHERE, { from: UPDATES, kind: "says", months: THREE_YEARS }],
    from: [source("20.12.2 e 20.12.3.1"), ...HOURS],
    id: "short-jobs",
    lasts: [
      HOURS_ELSEWHERE,
      {
        from: [...HOURS, source("anexo I, tabela 2")],
        kind: "says",
        minutes: SHORTEST_HOURS * HOUR,
      },
    ],
    starts: UPDATE_STARTS,
    who: { en: "Whoever does one short job there", pt: "Quem faz ali um serviço de curta duração" },
  },
  {
    ...shared,
    again: [silent(NR_20)],
    from: [source("20.12.5")],
    id: "passers-by",
    lasts: [
      HOURS_ELSEWHERE,
      { from: [source("anexo I, a")], kind: "says", minutes: FIRST_COURSE_HOURS * HOUR },
    ],
    who: {
      en: "Whoever goes in and doesn’t touch the fuel",
      pt: "Quem entra na área e não lida com o combustível",
    },
  },
];
