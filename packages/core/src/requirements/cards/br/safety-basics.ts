import { type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import { NR_COST, NR_COST_TEXTS } from "./nr-training";
import { SAMU } from "./texts/health-pages";
import { NR_23, NR_9 } from "./texts/work-places";
import { NR_1 } from "./texts/work-rules";

const source = (article: string) => ({ article, text: NR_1.id });

export const brSafetyBasics: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [source("1.4.4, a")],
      id: "risks",
      words: { en: "The risks where you work", pt: "Os riscos do lugar onde você trabalha" },
    },
    {
      by: "lesson",
      from: [source("1.4.4, b")],
      id: "prevention",
      words: { en: "How to avoid and control them", pt: "Como evitar e controlar esses riscos" },
    },
    {
      by: "lesson",
      from: [source("1.4.4, c")],
      id: "measures",
      words: { en: "What the company already does", pt: "O que a empresa já faz" },
    },
    {
      by: "lesson",
      from: [source("1.4.4, d")],
      id: "emergency",
      words: { en: "What to do in an emergency", pt: "O que fazer numa emergência" },
    },
    {
      by: "lesson",
      from: [source("1.4.4, e"), source("1.4.3 a 1.4.3.3")],
      id: "right-to-stop",
      words: {
        en: "The right to stop when there’s serious danger, and who to tell",
        pt: "O direito de parar quando há perigo grave, e a quem avisar",
      },
    },
    {
      by: "person",
      from: [{ article: "Anexo I, 6.1, b", text: NR_9.id }],
      id: "vibration",
      who: {
        en: "Somebody who knows the tool or the vehicle",
        pt: "Alguém que conheça a ferramenta ou o veículo",
      },
      words: {
        en: "For whoever uses tools or drives vehicles or machines that shake: what that does to the body, how to use them, and the right to tell the boss when it’s worse than usual",
        pt: "Para quem usa ferramenta ou dirige veículo ou máquina que vibra: o que isso faz com o corpo, como usar, e o direito de avisar a chefia quando vibra mais que o normal",
      },
    },
    {
      by: "company",
      from: [source("1.4.1, c")],
      id: "work-orders",
      todo: { en: "Write your safety instructions", pt: "Escrever suas instruções de segurança" },
      words: {
        en: "Your safety instructions, in writing and known by everybody",
        pt: "Suas instruções de segurança, por escrito e conhecidas por todo mundo",
      },
    },
    {
      by: "company",
      from: [{ article: "23.3.2", text: NR_23.id }],
      id: "fire-information",
      todo: {
        en: "Tell everybody what to do in a fire",
        pt: "Explicar a todos o que fazer num incêndio",
      },
      words: {
        en: "Telling everybody how to use the fire equipment, how to get out and what the alarm sounds like",
        pt: "Contar a todo mundo como usar o equipamento contra incêndio, como sair e como é o alarme",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [silent(NR_1)],
  check: [],
  cost: NR_COST,
  groups: [
    {
      again: [{ kind: "silent", read: [NR_1.id] }],
      first: [
        { countedFrom: "firstDay", from: [source("1.4.4")], kind: "says", limits: [{ days: 0 }] },
      ],
      from: [source("1.4.4")],
      holds: [silent(NR_1)],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "silent", read: [NR_1.id] }],
      starts: [
        {
          from: [source("1.4.4")],
          kind: "says",
          words: {
            en: "When somebody moves to a job with other risks",
            pt: "Quando alguém muda para uma função com outros riscos",
          },
        },
      ],
      who: { en: "Everybody new", pt: "Quem acabou de chegar" },
    },
  ],
  id: "br-safety-basics",
  languages: ["pt"],
  lessons: [
    {
      covers: ["risks"],
      picture: "warning triangle",
      title: { en: "What can hurt you here", pt: "O que pode machucar você aqui" },
    },
    {
      covers: ["prevention", "measures"],
      picture: "hard hat",
      title: { en: "How we avoid accidents", pt: "Como a gente evita acidentes" },
    },
    {
      covers: ["emergency"],
      from: [{ article: "Quando chamar", text: SAMU.id }],
      picture: "siren",
      title: { en: "In an emergency", pt: "Numa emergência" },
    },
    {
      covers: ["right-to-stop"],
      picture: "hand",
      title: { en: "When you can stop work", pt: "Quando você pode parar o trabalho" },
    },
  ],
  name: { en: "NR-1: Safety on day one", pt: "NR-1: Segurança no primeiro dia" },
  needs: [
    {
      id: "risks",
      words: {
        en: "The risks of each workplace and what you do about them",
        pt: "Os riscos de cada local e o que vocês fazem para controlar cada um",
      },
    },
    {
      id: "emergencyPlan",
      words: {
        en: "Exits, meeting points and who to call",
        pt: "Saídas, pontos de encontro e para quem ligar",
      },
    },
    {
      id: "contacts",
      words: { en: "Who to tell about a danger", pt: "Quem avisar quando há perigo" },
    },
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [source("1.4.4.1")],
      kind: "says",
      words: {
        en: "Yes. The rule accepts training, a talk or a document, on paper or on a screen. It has to be about your own workplaces.",
        pt: "Sim. A norma aceita treinamento, conversa ou documento, no papel ou na tela. O conteúdo precisa ser sobre os seus locais de trabalho.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [{ kind: "silent", read: [NR_1.id] }],
    keeps: [{ kind: "silent", read: [NR_1.id] }],
  },
  subject: "safetyBasics",
  texts: [NR_1, NR_23, NR_9, SAMU, ...NR_COST_TEXTS],
  who: {
    from: [source("1.4.4"), source("1.2.1.1")],
    words: {
      en: "Every company with employees under Brazil’s labor law (CLT), of any size.",
      pt: "Toda empresa com empregados pela CLT, de qualquer tamanho.",
    },
  },
};
