import { type LawGroup } from "../../requirement-contract";
import { silent } from "../unsaid";
import { NR_TRAINING_STARTS } from "./nr-training";
import { RDC_222, RDC_611, RDC_63 } from "./texts/health-surveillance";
import { NR_32 } from "./texts/work-places";

const work = (article: string) => ({ article, text: NR_32.id });
const care = (article: string) => ({ article, text: RDC_63.id });
const waste = (article: string) => ({ article, text: RDC_222.id });
const rays = (article: string) => ({ article, text: RDC_611.id });

const DUTY = [
  care("art. 29 e 32"),
  work("32.2.4.9"),
  waste("art. 91"),
  work("32.5.1"),
  work("32.8.1 e 32.8.1.1"),
];

const shared = {
  holds: [silent(NR_32, RDC_63, RDC_222, RDC_611)],
  lasts: [silent(NR_32, RDC_63, RDC_222, RDC_611)],
} satisfies Partial<LawGroup>;

/** Patients, waste and cleaning have the same dates, so they're one group, and each line says who it's for. */
export const HEALTH_SERVICE_GROUPS: LawGroup[] = [
  {
    ...shared,
    again: [
      {
        from: DUTY,
        kind: "says",
        months: "companySets",
        words: { en: "It has to be ongoing.", pt: "Precisa ser contínuo." },
      },
    ],
    first: [
      { countedFrom: "newRole", from: [care("art. 32")], kind: "says", limits: [{ days: 0 }] },
    ],
    from: DUTY,
    id: "them",
    isEveryone: true,
    reaches: [{ does: ["healthCare"] }],
    starts: NR_TRAINING_STARTS,
    who: {
      en: "Everybody who works there, outside and temporary staff too, each for their own work",
      pt: "Todo mundo que trabalha ali, terceirizados e temporários também, cada um para a sua atividade",
    },
  },
  {
    ...shared,
    again: [{ from: [rays("art. 15")], kind: "says", months: 12 }],
    first: [
      {
        countedFrom: "newRole",
        from: [rays("art. 15, § 1º, II")],
        kind: "says",
        limits: [{ days: 0 }],
      },
    ],
    from: [rays("art. 2º"), rays("art. 15")],
    id: "x-rays",
    reaches: [{ does: ["healthCare"], is: { usesXrays: true } }],
    starts: [
      {
        from: [rays("art. 15, § 1º, II")],
        kind: "says",
        words: {
          en: "When there’s a new procedure, technique or machine",
          pt: "Quando chega um processo, uma técnica ou um aparelho novo",
        },
      },
    ],
    who: { en: "The whole X-ray team", pt: "Toda a equipe do raio X" },
  },
];
