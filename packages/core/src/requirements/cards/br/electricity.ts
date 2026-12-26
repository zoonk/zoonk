import { type LawWithoutCourse } from "../../requirement-contract";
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
import { NR_10, NR_10_NEXT, ORDINANCE_737 } from "./texts/risky-work";
import { NR_1 } from "./texts/work-rules";

const COURSE_MINUTES = 2400;

const source = (article: string) => ({ article, text: NR_10.id });
const next = (article: string) => ({ article, text: NR_10_NEXT.id });

const TEACHER = {
  en: "A qualified instructor, with somebody who answers for the training",
  pt: "Instrutor qualificado, com um responsável técnico pelo treinamento",
};

export const brElectricity: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [source("10.8.8"), source("Anexo III, 1")],
      id: "course",
      who: TEACHER,
      words: {
        en: "The basic course: the dangers of electricity and how to prevent accidents",
        pt: "O curso básico: os riscos da eletricidade e como evitar acidentes",
      },
    },
    {
      by: "person",
      from: [source("Anexo III, 2")],
      id: "power-grid",
      who: TEACHER,
      words: {
        en: "For whoever works on the power grid or close to it (SEP): the second course, 40 hours more",
        pt: "Para quem trabalha na rede de energia ou perto dela (SEP): o curso complementar, de mais 40 horas",
      },
    },
    {
      by: "person",
      from: [source("10.8.9")],
      id: "nearby",
      who: { en: "Somebody who knows the risks there", pt: "Alguém que conheça os riscos dali" },
      words: {
        en: "For whoever does other work close to it: how to see the risks and stay safe",
        pt: "Para quem faz outro trabalho ali perto: como perceber os riscos e se proteger",
      },
    },
    {
      by: "company",
      from: [source("10.8.4 e 10.8.8.1"), source("10.8.6")],
      id: "authorization",
      todo: {
        en: "Write each person’s permission down",
        pt: "Registrar a autorização de cada pessoa",
      },
      words: {
        en: "The company’s permission for each person, after they pass, in their employee record",
        pt: "A autorização da empresa para cada pessoa aprovada no curso, no registro de empregado",
      },
    },
    {
      by: "company",
      from: [source("10.8.7")],
      id: "health",
      todo: { en: "Get each person’s health check", pt: "Fazer o exame de saúde de cada pessoa" },
      words: {
        en: "A health check that fits the work",
        pt: "Um exame de saúde de acordo com o trabalho",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [NR_TECHNICAL_LEAD_FIRST],
  changes: [
    {
      from: [
        { article: "art. 5º", text: ORDINANCE_737.id },
        next("10.9.2"),
        next("10.9.10"),
        next("10.9.13"),
      ],
      inLessons: false,
      means: {
        en: "A new text of NR-10 replaces today’s. The course every 2 years takes at least 16 hours, and practice has to be in person.",
        pt: "Um novo texto da NR-10 substitui o de hoje. O treinamento a cada 2 anos passa a ter pelo menos 16 horas, e a prática tem que ser presencial.",
      },
      since: "2027-06-01",
      words: { en: "June 1, 2027: NR-10 changes", pt: "1º de junho de 2027: a NR-10 muda" },
    },
  ],
  check: [
    {
      from: [source("10.8.4 e 10.8.8.1")],
      mark: null,
      words: {
        en: "A test at the end of the course. Only whoever passes gets the permission.",
        pt: "Uma avaliação no fim do curso. Só recebe a autorização quem é aprovado.",
      },
    },
  ],
  cost: NR_COST,
  groups: [
    {
      again: [{ from: [source("10.8.8.2")], kind: "says", months: 24 }],
      first: [
        {
          countedFrom: "newRole",
          from: [source("10.8.4 e 10.8.8.1"), { article: "1.7.1.2.1", text: NR_1.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [source("10.1.2 e 10.8.8")],
      holds: [silent(NR_10, NR_1)],
      id: "them",
      lasts: [
        { from: [source("Anexo III, 1")], kind: "says", minutes: COURSE_MINUTES, round: "first" },
        silent(NR_10),
      ],
      reaches: [{ does: ["electricity"] }],
      starts: [
        {
          from: [source("10.8.8.2, a")],
          kind: "says",
          words: {
            en: "When somebody changes jobs or comes from another company",
            pt: "Quando alguém muda de função ou vem de outra empresa",
          },
        },
        {
          from: [source("10.8.8.2, b")],
          kind: "says",
          words: {
            en: "When somebody comes back after more than 3 months away",
            pt: "Quando alguém volta depois de mais de 3 meses fora",
          },
        },
        {
          from: [source("10.8.8.2, c")],
          kind: "says",
          words: {
            en: "When the installation or the way of working changes a lot",
            pt: "Quando a instalação ou o jeito de trabalhar muda bastante",
          },
        },
        ...NR_TRAINING_STARTS.slice(1, 2),
      ],
      who: {
        en: "Whoever works on electrical installations",
        pt: "Quem trabalha em instalações elétricas",
      },
    },
  ],
  id: "br-electricity",
  languages: ["pt"],
  name: { en: "NR-10: Work with electricity", pt: "NR-10: Trabalho com eletricidade" },
  needs: [NR_TECHNICAL_LEAD],
  online: [
    {
      from: [{ article: "1.7.9 e 1.7.9.1", text: NR_1.id }],
      kind: "says",
      words: {
        en: "The theory, yes, following NR-1’s rules for distance training. Practice, no.",
        pt: "A teoria, sim, seguindo as regras da NR-1 para o ensino a distância. A prática, não.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: { keepFor: [silent(NR_10, NR_1)], keeps: [NR_CERTIFICATE] },
  subject: "electricity",
  texts: [NR_10, NR_1, NR_10_NEXT, ORDINANCE_737, ...NR_COST_TEXTS],
  who: {
    from: [source("10.1.2 e 10.8.8")],
    words: {
      en: "Every company where somebody installs, repairs or runs electrical installations, or works close to them.",
      pt: "Toda empresa em que alguém monta, conserta ou opera instalações elétricas, ou trabalha perto delas.",
    },
  },
});
