import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { HEALTH_SERVICE_GROUPS } from "./health-service-groups";
import {
  NR_COST,
  NR_COST_TEXTS,
  NR_PAID_TIME,
  NR_TECHNICAL_LEAD,
  NR_TECHNICAL_LEAD_FIRST,
  NR_TRAINING_PROOF,
} from "./nr-training";
import { LEI_6437, RDC_222, RDC_36, RDC_611, RDC_63 } from "./texts/health-surveillance";
import { NR_32 } from "./texts/work-places";
import { NR_1 } from "./texts/work-rules";

const work = (article: string) => ({ article, text: NR_32.id });
const care = (article: string) => ({ article, text: RDC_63.id });
const waste = (article: string) => ({ article, text: RDC_222.id });
const rays = (article: string) => ({ article, text: RDC_611.id });

export const brHealthServices: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [care("art. 33"), work("32.2.4.9 e 32.2.4.9.1")],
      id: "course",
      words: {
        en: "The risks there, hygiene, protective equipment and clothes, how to prevent an accident and what to do in one",
        pt: "Os riscos dali, higiene, equipamento e roupa de proteção, como evitar um acidente e o que fazer se acontecer",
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
        en: "Separating, packing and carrying health care waste safely, and what each symbol and color means. Article 91 lists every topic",
        pt: "Separar, embalar e levar o lixo de saúde com segurança, e o que cada símbolo e cor quer dizer. O art. 91 lista todos os temas",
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
      from: [rays("art. 15"), rays("art. 15, § 1º, II"), rays("art. 15, § 1º, III, e § 2º")],
      id: "x-rays",
      who: { en: "A trained instructor", pt: "Um instrutor capacitado" },
      words: {
        en: "The service’s routines, patient safety and protection from radiation, in theory and practice, with a check that it worked",
        pt: "As rotinas do serviço, a segurança do paciente e a proteção contra a radiação, na teoria e na prática, com uma avaliação no fim",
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
        en: "Patient safety, except in a professional’s own office, a lab, a mobile unit or care at home",
        pt: "Segurança do paciente, menos em consultório individual, laboratório, unidade móvel e atendimento em casa",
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
    NR_PAID_TIME,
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
  groups: HEALTH_SERVICE_GROUPS,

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
    keepFor: [
      {
        after: "training",
        for: { groups: ["cleaners"] },
        from: [waste("art. 6º, X e parágrafo único"), work("32.8.1 e 32.8.1.1")],
        kind: "says",
        words: {
          en: "The proof of the cleaners’ training, outside staff too, at the workplace",
          pt: "O comprovante de quem faz a limpeza, terceirizados também, no local de trabalho",
        },
        years: 5,
      },
      {
        after: "training",
        for: { groups: ["x-rays"] },
        from: [rays("art. 16"), work("32.4.7")],
        kind: "says",
        words: {
          en: "The records of the X-ray team. At a radiation facility, each person’s own file is kept for 30 years after they leave",
          pt: "Os registros da equipe do raio X. Numa instalação radiativa, o registro individual fica guardado por 30 anos depois da saída",
        },
        years: 5,
      },
      ...NR_TRAINING_PROOF.keepFor,
    ],
    keeps: [
      ...NR_TRAINING_PROOF.keeps,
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
    from: [work("32.1.2"), care("art. 3º"), waste("art. 2º"), work("32.3.6.1, 32.3.10.1 e 32.9.1")],
    words: {
      en: "Clinics, dentists, labs, hospitals and every other health service, public or private. The waste rules reach vets, pharmacies, beauty salons, tattoo studios and care at home too. Chemicals, chemotherapy and maintenance have trainings of their own in NR-32.",
      pt: "Clínicas, consultórios, laboratórios, hospitais e qualquer outro serviço de saúde, público ou particular. As regras do lixo valem também para veterinários, farmácias, salões de beleza, estúdios de tatuagem e atendimento em casa. Produtos químicos, quimioterapia e manutenção têm treinamento próprio na NR-32.",
    },
  },
  work: ["healthCare"],
});
