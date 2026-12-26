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
        en: "The risks there, hygiene, protective equipment and clothes, and preventing accidents and handling one",
        pt: "Os riscos dali, higiene, equipamento e roupa de proteção, como evitar acidentes e o que fazer quando acontecem",
      },
    },
    {
      by: "person",
      from: [
        work("32.2.4.9, c"),
        work("32.2.4.16.2 e Anexo III, 7.1"),
        work("32.10.3"),
        work("32.10.12, a"),
      ],
      id: "practice",
      who: {
        en: "Somebody who knows the work, and a health professional for infections",
        pt: "Alguém que conheça o trabalho e, para infecções, um profissional de saúde",
      },
      words: {
        en: "How infections spread, safe needles and blades, running each device and moving patients without getting hurt",
        pt: "Como se pega uma infecção, agulhas e lâminas seguras, operar cada aparelho e mover pacientes sem se machucar",
      },
    },
    {
      by: "lesson",
      from: [waste("art. 91"), work("32.5.1"), work("32.8.1 e 32.8.1.1")],
      id: "waste",
      words: {
        en: "Whoever handles the waste: separating, packing, carrying, and its symbols. Whoever cleans: also infections, chemicals and labels",
        pt: "Quem lida com o lixo: separar, embalar, levar, e os símbolos. Quem limpa: também infecções, produtos químicos e rótulos",
      },
    },
    {
      by: "person",
      for: { groups: ["x-rays"] },
      from: [rays("art. 15"), rays("art. 15, § 1º, II"), rays("art. 15, § 1º, III, e § 2º")],
      id: "x-rays",
      who: { en: "A trained instructor", pt: "Um instrutor capacitado" },
      words: {
        en: "Routines, patient safety and protection from radiation, in theory and practice, with a check that it worked",
        pt: "As rotinas, a segurança do paciente e a proteção contra a radiação, na teoria e na prática, com uma avaliação no fim",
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
        en: "Patient safety, except in a professional’s own office, a lab, a mobile unit or home care",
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
        en: "Written instructions on the routine and avoiding accidents",
        pt: "Instruções por escrito sobre a rotina e a prevenção de acidentes",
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
        en: "Health inspectors can also warn, fine or close the place.",
        pt: "A vigilância sanitária também pode advertir, multar ou interditar o lugar.",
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
      words: { en: "Only the theory.", pt: "Só a teoria." },
    },
  ],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [
      {
        after: "training",
        from: [waste("art. 6º, X e parágrafo único"), work("32.8.1 e 32.8.1.1")],
        kind: "says",
        words: {
          en: "Proof of the cleaners’ training, outside staff too, at the workplace",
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
          en: "The X-ray team’s records. At a radiation facility, each person’s file, 30 years after they leave",
          pt: "Os registros da equipe do raio X. Numa instalação radiativa, o registro individual, 30 anos depois da saída",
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
          en: "A record of each training too: day, time, hours, content, who taught and who came, with what each trained in.",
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
      en: "Every health service: clinics, dentists, labs, hospitals. The waste rules reach vets, pharmacies, beauty and tattoo studios and home care too. Chemicals, chemotherapy and maintenance have trainings of their own.",
      pt: "Todo serviço de saúde: clínicas, consultórios, laboratórios, hospitais. As regras do lixo valem também para veterinários, farmácias, salões de beleza, estúdios de tatuagem e atendimento em casa. Produtos químicos, quimioterapia e manutenção têm treinamento próprio.",
    },
  },
  work: ["healthCare"],
});
