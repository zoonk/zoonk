import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import {
  NR_COST,
  NR_COST_TEXTS,
  NR_OTHERS_PROOF,
  NR_PAID_TIME,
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
      for: { groups: ["supervisors"] },
      from: [source("anexo III, 2.1, a")],
      id: "supervising",
      who: TEACHER,
      words: {
        en: "For whoever lets people in: also the law, protecting the lungs, places that can explode, and rescue",
        pt: "Para quem autoriza a entrada: também a legislação, proteção respiratória, áreas que podem explodir e salvamento",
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
    {
      by: "company",
      from: [source("33.5.19.1 e 33.5.19.2")],
      id: "health",
      todo: {
        en: "Get each person’s health check",
        pt: "Fazer a avaliação de saúde de cada pessoa",
      },
      words: {
        en: "A check of body and mind, with the ASO saying they may do this work",
        pt: "Avaliação física e mental, com a aptidão escrita no ASO",
      },
    },
    NR_PAID_TIME,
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
    keepFor: NR_OTHERS_PROOF.keepFor,
    keeps: [
      ...NR_OTHERS_PROOF.keeps,
      {
        fields: ["content"],
        from: [source("33.6.5")],
        kind: "says",
        words: {
          en: "The certificate also names the kind of space and the work, and has the agreement of whoever answers for those spaces.",
          pt: "O certificado também traz o tipo de espaço, as atividades e a concordância de quem responde por esses espaços.",
        },
      },
    ],
  },
  subject: "confinedSpaces",
  texts: [NR_33, NR_1, ...NR_COST_TEXTS],
  who: {
    from: [source("33.2.1 e 33.2.2")],
    words: {
      en: "Every company where somebody goes into a place not made to stay in, hard to get in and out of, where the air can be dangerous or what’s stored can bury or drown them: a tank, a silo, a manhole. A rescue team has hours of its own.",
      pt: "Toda empresa em que alguém entra num lugar que não foi feito para ficar, difícil de entrar e sair, com ar que pode ser perigoso ou material que pode soterrar ou afogar: tanque, silo, bueiro. A equipe de resgate tem horas próprias.",
    },
  },
});
