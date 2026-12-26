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
import { LEI_6437, RDC_222, RDC_36, RDC_611, RDC_63 } from "./texts/health-surveillance";
import { NR_32 } from "./texts/work-places";
import { NR_1 } from "./texts/work-rules";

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

export const brHealthServices: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [care("art. 33"), work("32.2.4.9 e 32.2.4.9.1")],
      id: "course",
      words: {
        en: "The risks there, hygiene, protective equipment and clothes, and what to do in an accident",
        pt: "Os riscos dali, higiene, equipamento e roupa de proteção, e o que fazer num acidente",
      },
    },
    {
      by: "person",
      for: { groups: ["patients"] },
      from: [work("32.2.4.9, c")],
      id: "infections",
      who: {
        en: "A health professional who knows these risks",
        pt: "Um profissional de saúde que conheça esses riscos",
      },
      words: {
        en: "How infections spread at work and how to avoid them",
        pt: "Como se pega uma infecção no trabalho, e como evitar",
      },
    },
    {
      by: "person",
      for: { groups: ["patients"] },
      from: [work("32.2.4.16.2 e Anexo III, 7.1")],
      id: "needles",
      who: { en: "Somebody who knows the device", pt: "Alguém que conheça o dispositivo" },
      words: {
        en: "Using needles and blades with a safety device",
        pt: "Usar agulhas e lâminas com dispositivo de segurança",
      },
    },
    {
      by: "lesson",
      for: { groups: ["waste"] },
      from: [waste("art. 91"), work("32.5.1")],
      id: "waste",
      words: {
        en: "Separating, packing and carrying health care waste, and what each symbol and color means",
        pt: "Separar, embalar e levar o lixo de saúde, e o que cada símbolo e cor quer dizer",
      },
    },
    {
      by: "lesson",
      for: { groups: ["cleaners"] },
      from: [work("32.8.1 e 32.8.1.1")],
      id: "cleaning",
      words: {
        en: "For cleaners: hygiene, infections, chemicals, labels, protective equipment and emergencies",
        pt: "Para a limpeza: higiene, infecções, produtos químicos, rótulos, equipamento de proteção e emergências",
      },
    },
    {
      by: "person",
      for: { groups: ["x-rays"] },
      from: [rays("art. 15"), rays("art. 15, § 1º, II")],
      id: "x-rays",
      who: { en: "A trained instructor", pt: "Um instrutor capacitado" },
      words: {
        en: "Working safely with radiation, in theory and practice",
        pt: "Trabalhar com segurança com radiação, na teoria e na prática",
      },
    },
    {
      by: "person",
      from: [work("32.10.3"), work("32.10.12, a")],
      id: "equipment",
      who: { en: "Somebody who knows the work", pt: "Alguém que conheça o trabalho" },
      words: {
        en: "Running each device before using it, and moving patients without getting hurt",
        pt: "Operar cada aparelho antes de usar, e mover pacientes sem se machucar",
      },
    },
    {
      by: "lesson",
      from: [
        { article: "art. 7º, VIII", text: RDC_36.id },
        { article: "art. 2º", text: RDC_36.id },
      ],
      id: "patient-safety",
      words: {
        en: "Patient safety, except in a professional’s own office, a lab, or care at home",
        pt: "Segurança do paciente, menos em consultório individual, laboratório e atendimento em casa",
      },
    },
    {
      by: "company",
      from: [work("32.2.4.10 e 32.2.4.10.1")],
      id: "instructions",
      todo: {
        en: "Hand out written instructions, and keep the receipts",
        pt: "Entregar instruções por escrito e guardar os recibos",
      },
      words: {
        en: "Written instructions on the routine and on avoiding accidents, with each person’s receipt",
        pt: "Instruções por escrito sobre a rotina e a prevenção de acidentes, com recibo de cada pessoa",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [NR_TECHNICAL_LEAD_FIRST],
  cost: [
    ...NR_COST,
    {
      from: [care("art. 66"), waste("art. 94"), { article: "art. 2º", text: LEI_6437.id }],
      kind: "says",
      words: {
        en: "Health inspectors can also warn the company, fine it or close part or all of it.",
        pt: "A vigilância sanitária também pode advertir, multar ou interditar parte ou todo o lugar.",
      },
    },
  ],
  groups: [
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
  ],
  id: "br-health-services",
  languages: ["pt"],
  name: {
    en: "NR-32: Safety in clinics and infections",
    pt: "NR-32: Segurança em clínicas e infecções",
  },
  needs: [NR_TECHNICAL_LEAD],
  online: [
    {
      from: [{ article: "1.7.9 e 1.7.9.1", text: NR_1.id }, work("32.2.4.9, c")],
      kind: "says",
      words: {
        en: "Only the theory, and a health professional has to be the one who teaches about infections.",
        pt: "Só a teoria, e quem ensina sobre infecções tem que ser um profissional de saúde.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [silent(NR_32, RDC_63, RDC_222, RDC_611)],
    keeps: [
      NR_CERTIFICATE,
      {
        fields: [
          "content",
          "date",
          "hours",
          "instructorQualifications",
          "instructors",
          "personName",
        ],
        from: [
          work("32.2.4.9.2"),
          care("art. 32, parágrafo único"),
          care("art. 31"),
          rays("art. 15, § 3º"),
        ],
        kind: "says",
        words: {
          en: "A record of each training too: the day, the time, how long, what was taught, who taught and who took it, with what each trained in.",
          pt: "Também um registro de cada capacitação: data, horário, carga horária, conteúdo, quem ensinou e quem participou, com a formação de cada um.",
        },
      },
    ],
  },
  subject: "bloodAndNeedles",
  texts: [NR_32, RDC_63, RDC_222, RDC_611, RDC_36, LEI_6437, NR_1, ...NR_COST_TEXTS],
  who: {
    from: [work("32.1.2"), care("art. 3º"), waste("art. 2º")],
    words: {
      en: "Clinics, dentists, labs, hospitals and every other health service, public or private. The waste rules reach vets and care at home too.",
      pt: "Clínicas, consultórios, laboratórios, hospitais e qualquer outro serviço de saúde, público ou particular. As regras do lixo valem também para veterinários e atendimento em casa.",
    },
  },
});
