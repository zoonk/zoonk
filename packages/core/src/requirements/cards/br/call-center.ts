import { type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import {
  NR_COST,
  NR_COST_TEXTS,
  NR_TECHNICAL_LEAD_FIRST,
  NR_TRAINING_ASKS,
  NR_TRAINING_NEEDS,
  NR_TRAINING_PROOF,
  NR_TRAINING_STARTS,
  NR_TRAINING_TEST,
} from "./nr-training";
import { NR_17_CALL_CENTER } from "./texts/work-places";
import { NR_1 } from "./texts/work-rules";

const FIRST_TRAINING_MINUTES = 240;

const source = (article: string) => ({ article, text: NR_17_CALL_CENTER.id });

export const brCallCenter: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [source("7.1.2, a")],
      id: "risks",
      words: {
        en: "What makes people ill in a call center",
        pt: "O que adoece quem trabalha numa central",
      },
    },
    {
      by: "lesson",
      from: [source("7.1.2, b")],
      id: "prevention",
      words: { en: "What reduces those risks", pt: "O que diminui esses riscos" },
    },
    {
      by: "lesson",
      from: [source("7.1.2, c")],
      id: "symptoms",
      words: {
        en: "Early signs in muscles, mind, voice, hearing and sight",
        pt: "Sinais nos músculos, na mente, na voz, na audição e na visão",
      },
    },
    {
      by: "lesson",
      from: [source("7.1.2, d")],
      id: "workstation",
      words: {
        en: "Adjusting the chair and the desk, switching ears with the headset, and keeping it clean",
        pt: "Como ajustar cadeira e mesa, alternar a orelha do fone e manter ele limpo",
      },
    },
    {
      by: "company",
      from: [source("7.1.2.2")],
      id: "handout",
      todo: { en: "Hand out the course content", pt: "Entregar o conteúdo do curso" },
      words: {
        en: "The course content, handed to each person",
        pt: "O conteúdo do curso, entregue a cada pessoa",
      },
    },
    {
      by: "company",
      from: [source("7.3")],
      id: "contributors",
      todo: {
        en: "Bring in your occupational doctor and the PGR’s lead",
        pt: "Envolver a medicina do trabalho e quem cuida do PGR",
      },
      words: {
        en: "Your occupational doctor, whoever runs your plan against risks (PGR) and the others in the rule help write it, teach it and judge the results",
        pt: "A medicina do trabalho, quem cuida do PGR e os outros que a norma lista participam do conteúdo, das aulas e da avaliação",
      },
    },
    ...NR_TRAINING_ASKS,
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [NR_TECHNICAL_LEAD_FIRST],
  check: [NR_TRAINING_TEST],
  cost: NR_COST,
  groups: [
    {
      again: [{ from: [source("7.1.2.1")], kind: "says", months: 6 }],
      first: [
        { countedFrom: "firstDay", from: [source("7.1.2.1")], kind: "says", limits: [{ days: 0 }] },
      ],
      from: [source("2.1, 2.1.1.1, 7.1 e 7.1.1")],
      holds: [silent(NR_17_CALL_CENTER, NR_1)],
      id: "them",
      lasts: [
        {
          from: [source("7.1.2.1")],
          kind: "says",
          minutes: FIRST_TRAINING_MINUTES,
          round: "first",
        },
        silent(NR_17_CALL_CENTER),
      ],
      starts: [
        {
          from: [source("7.2")],
          kind: "says",
          words: {
            en: "When a new method, tool, kind of call or manager’s rule brings new risks",
            pt: "Quando um método, um equipamento, um tipo de atendimento ou uma mudança de gestão traz novos riscos",
          },
        },
        ...NR_TRAINING_STARTS.slice(1),
      ],
      who: {
        en: "Whoever answers customers, managers and temporary workers too",
        pt: "Quem atende, quem lidera e quem é temporário",
      },
    },
  ],
  id: "br-call-center",
  languages: ["pt"],
  lessons: [
    {
      covers: ["risks"],
      picture: "clock",
      title: { en: "What a day of calls does to you", pt: "O que um dia de ligações faz com você" },
    },
    {
      covers: ["symptoms"],
      picture: "hand",
      title: { en: "Neck, shoulders and hands", pt: "Pescoço, ombros e mãos" },
    },
    {
      covers: ["symptoms"],
      picture: "ear",
      title: { en: "Voice, ears and eyes", pt: "Voz, ouvidos e olhos" },
    },
    {
      covers: ["symptoms", "prevention"],
      picture: "speech bubble",
      title: { en: "Pressure and angry customers", pt: "Pressão e cliente agressivo" },
    },
    {
      covers: ["prevention"],
      picture: "coffee cup",
      title: { en: "Breaks are part of the job", pt: "Pausa faz parte do trabalho" },
    },
    {
      covers: ["workstation"],
      picture: "chair",
      title: { en: "Set up your desk", pt: "Ajuste o seu posto" },
    },
  ],
  name: { en: "NR-17: Health in the call center", pt: "NR-17: Saúde na central de atendimento" },
  needs: [
    {
      id: "equipment",
      words: {
        en: "The chairs, desks and headsets people use",
        pt: "As cadeiras, as mesas e os fones que as pessoas usam",
      },
    },
    {
      id: "contacts",
      words: {
        en: "Who to look for after a hard call or a symptom",
        pt: "Quem procurar depois de uma ligação difícil ou de um sintoma",
      },
    },
    ...NR_TRAINING_NEEDS,
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [{ article: "1.7.9", text: NR_1.id }],
      kind: "says",
      words: {
        en: "Yes, following NR-1’s rules for distance training.",
        pt: "Sim, seguindo as regras da NR-1 para o ensino a distância.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: NR_TRAINING_PROOF,
  subject: "callCenter",
  texts: [NR_17_CALL_CENTER, NR_1, ...NR_COST_TEXTS],
  who: {
    from: [source("2.1, 2.1.1.1, 7.1 e 7.1.1"), source("2.1.2")],
    words: {
      en: "Every company where people serve customers from a distance, by phone or message, with a headset and a computer at the same time, even when it’s only one of its departments.",
      pt: "Toda empresa em que alguém atende clientes a distância, por telefone ou mensagem, com fone e computador ao mesmo tempo, mesmo que seja só um dos setores.",
    },
  },
  work: ["callCenter"],
};
