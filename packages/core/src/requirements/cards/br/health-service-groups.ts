import { type LawGroup } from "../../requirement-contract";
import { silent } from "../unsaid";
import { NR_TRAINING_STARTS } from "./nr-training";
import { RDC_222, RDC_611, RDC_63 } from "./texts/health-surveillance";
import { NR_32 } from "./texts/work-places";

const work = (article: string) => ({ article, text: NR_32.id });
const care = (article: string) => ({ article, text: RDC_63.id });
const waste = (article: string) => ({ article, text: RDC_222.id });
const rays = (article: string) => ({ article, text: RDC_611.id });

/** What every group here shares: before the work starts, and again by a plan the clinic sets. */
function describeGroup(
  group: Pick<LawGroup, "from" | "id" | "who"> &
    Partial<Pick<LawGroup, "again" | "first" | "isEveryone" | "reaches" | "starts">>,
): LawGroup {
  return {
    again: [
      {
        from: group.from,
        kind: "says",
        months: "companySets",
        words: {
          en: "It has to go on over time, not happen once.",
          pt: "Precisa ser contínuo, e não uma vez só.",
        },
      },
    ],
    first: [
      { countedFrom: "newRole", from: [care("art. 32")], kind: "says", limits: [{ days: 0 }] },
    ],
    holds: [silent(NR_32, RDC_63, RDC_222, RDC_611)],
    lasts: [silent(NR_32, RDC_63, RDC_222, RDC_611)],
    reaches: [{ does: ["healthCare"] }],
    starts: NR_TRAINING_STARTS,
    ...group,
  };
}

export const HEALTH_SERVICE_GROUPS: LawGroup[] = [
  describeGroup({
    from: [care("art. 29 e 32")],
    id: "them",
    isEveryone: true,
    who: {
      en: "Everybody who works there, outside staff too, each for their own work",
      pt: "Todo mundo que trabalha ali, terceirizados também, cada um para a sua atividade",
    },
  }),
  describeGroup({
    from: [work("32.2.4.9")],
    id: "patients",
    starts: [
      {
        from: [work("32.2.4.9, a")],
        kind: "says",
        words: {
          en: "Whenever the contact with infections changes",
          pt: "Sempre que muda o contato com agentes que causam infecção",
        },
      },
      ...NR_TRAINING_STARTS.slice(1),
    ],
    who: {
      en: "Whoever can catch an infection at work: from patients, blood or samples",
      pt: "Quem pode pegar uma infecção no trabalho: de pacientes, sangue ou amostras",
    },
  }),
  describeGroup({
    from: [waste("art. 91"), work("32.5.1")],
    id: "waste",
    who: {
      en: "Whoever handles the waste, temporary staff too",
      pt: "Quem lida com o lixo de saúde, temporários também",
    },
  }),
  describeGroup({
    from: [work("32.8.1 e 32.8.1.1")],
    id: "cleaners",
    who: { en: "Whoever cleans", pt: "Quem faz a limpeza" },
  }),
  describeGroup({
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
          en: "Whenever there’s a new procedure, technique or machine",
          pt: "Sempre que chega um processo, uma técnica ou um aparelho novo",
        },
      },
    ],
    who: { en: "The whole X-ray team", pt: "Toda a equipe do raio X" },
  }),
];
