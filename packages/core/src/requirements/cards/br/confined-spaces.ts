import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import {
  NR_CERTIFICATE,
  NR_COST,
  NR_COST_TEXTS,
  NR_TECHNICAL_LEAD,
  NR_TECHNICAL_LEAD_FIRST,
  NR_TRAINING_STARTS,
} from "./nr-training";
import { NR_33 } from "./texts/risky-work";
import { NR_1 } from "./texts/work-rules";

const HOUR = 60;
const ENTRANT_HOURS = 16;
const SUPERVISOR_HOURS = 40;
const YEARLY_HOURS = 8;

const source = (article: string) => ({ article, text: NR_33.id });
const TABLE = [source("anexo III, quadro 1")];

const TEACHER = {
  en: "An instructor who can show they know the subject",
  pt: "Instrutor com proficiência comprovada no assunto",
};

function describeGroup(
  hours: number,
  { id, who }: Pick<LawGroup, "id" | "who">,
): LawWithoutCourse["groups"][number] {
  return {
    again: [{ from: TABLE, kind: "says", months: 12 }],
    first: [
      {
        countedFrom: "newRole",
        from: [{ article: "1.7.1.2.1", text: NR_1.id }],
        kind: "says",
        limits: [{ days: 0 }],
      },
    ],
    from: [source("33.6.1 e 33.6.2")],
    holds: [silent(NR_33, NR_1)],
    id,
    lasts: [
      { from: TABLE, kind: "says", minutes: hours * HOUR, round: "first" },
      { from: TABLE, kind: "says", minutes: YEARLY_HOURS * HOUR, round: "again" },
    ],
    reaches: [{ does: ["confinedSpaces"] }],
    starts: [
      {
        from: [source("anexo III, quadro 1, eventual")],
        kind: "says",
        words: {
          en: "When somebody uses the equipment or goes in the wrong way",
          pt: "Quando alguém usa o equipamento ou entra do jeito errado",
        },
      },
      ...NR_TRAINING_STARTS,
    ],
    who,
  };
}

export const brConfinedSpaces: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [source("anexo III, 2.1, b")],
      id: "risks",
      who: TEACHER,
      words: {
        en: "The risks inside, how to control them, the entry permit and the equipment",
        pt: "Os riscos lá dentro, como controlar, a permissão de entrada (PET) e os equipamentos",
      },
    },
    {
      by: "person",
      from: [source("anexo III, 1.2")],
      id: "practice",
      who: TEACHER,
      words: {
        en: "Practice, for at least half of the hours, with rescue and first aid",
        pt: "Prática, em pelo menos metade das horas, com resgate e primeiros socorros",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [NR_TECHNICAL_LEAD_FIRST],
  check: [
    {
      from: [source("33.6.3")],
      mark: null,
      words: {
        en: "A test of what the person learned.",
        pt: "Uma avaliação do que a pessoa aprendeu.",
      },
    },
  ],
  cost: NR_COST,
  groups: [
    describeGroup(ENTRANT_HOURS, {
      id: "entrants",
      who: {
        en: "Whoever goes in, and whoever watches from outside",
        pt: "Quem entra, e quem vigia do lado de fora",
      },
    }),
    describeGroup(SUPERVISOR_HOURS, {
      id: "supervisors",
      who: { en: "Whoever lets people in", pt: "Quem autoriza a entrada (supervisor)" },
    }),
  ],
  id: "br-confined-spaces",
  languages: ["pt"],
  name: { en: "NR-33: Tanks, silos and other tight spaces", pt: "NR-33: Espaços confinados" },
  needs: [NR_TECHNICAL_LEAD],
  online: [
    {
      from: [source("anexo III, 1.2"), { article: "1.7.9.1", text: NR_1.id }],
      kind: "says",
      words: {
        en: "Not all of it. At least half is practice, and practice is in person.",
        pt: "Não inteiro. Pelo menos metade é prática, e a prática é presencial.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [silent(NR_33, NR_1)],
    keeps: [
      NR_CERTIFICATE,
      {
        fields: ["content"],
        from: [source("33.6.5")],
        kind: "says",
        words: {
          en: "The certificate also says the kind of space and the work done there.",
          pt: "O certificado também diz o tipo de espaço confinado e as atividades.",
        },
      },
    ],
  },
  subject: "confinedSpaces",
  texts: [NR_33, NR_1, ...NR_COST_TEXTS],
  who: {
    from: [source("33.2.1 e 33.2.2")],
    words: {
      en: "Every company where somebody goes into a place not made for people to stay in, with few ways out and air that can be dangerous, such as a tank, a silo or a manhole. A rescue team has hours of its own.",
      pt: "Toda empresa em que alguém entra num lugar que não foi feito para ficar dentro, com poucas saídas e ar que pode ser perigoso, como tanque, silo ou bueiro. A equipe de resgate tem horas próprias.",
    },
  },
});
