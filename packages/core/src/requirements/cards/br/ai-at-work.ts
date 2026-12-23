import { type Requirement } from "../../requirement-contract";
import { CERT_AI, LGPD } from "./texts";

const leaflet = (article: string) => ({ article, text: CERT_AI.id });

export const brAiAtWork: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [leaflet("Entenda as limitações da IA")],
      id: "limits",
      words: {
        en: "What AI can’t do, and why it makes things up",
        pt: "O que a IA não sabe fazer, e por que ela inventa",
      },
    },
    {
      by: "lesson",
      from: [
        leaflet("Não inclua dados sensíveis no prompt"),
        { article: "art. 6º, I a III e VII", text: LGPD.id },
      ],
      id: "data",
      words: { en: "What never goes into a prompt", pt: "O que nunca vai num prompt" },
    },
    {
      by: "lesson",
      from: [leaflet("Revise todas as respostas da IA")],
      id: "review",
      words: {
        en: "Checking every answer: the result is yours",
        pt: "Conferir toda resposta: o resultado é seu",
      },
    },
    {
      by: "lesson",
      from: [leaflet("Limite o que agentes podem decidir sozinhos")],
      id: "agents",
      words: {
        en: "What an AI may do by itself, and what waits for your yes",
        pt: "O que uma IA pode fazer sozinha, e o que espera o seu sim",
      },
    },
    {
      by: "lesson",
      from: [{ article: "art. 20", text: LGPD.id }],
      id: "decisions",
      words: {
        en: "Decisions about people: anybody can ask to have an automatic one reviewed",
        pt: "Decisões sobre pessoas: qualquer um pode pedir a revisão de uma decisão automática",
      },
    },
    {
      by: "company",
      from: [leaflet("Respeite as regras da empresa para uso de IA")],
      id: "ai-rules",
      words: {
        en: "Your rules: which AI tools people may use, and what for",
        pt: "Suas regras: quais ferramentas de IA as pessoas podem usar, e para quê",
      },
    },
  ],
  basis: "goodPractice",
  check: [],
  id: "br-ai-at-work",
  languages: ["pt"],
  lessons: [
    {
      covers: ["limits"],
      title: { en: "Sure of itself, and wrong", pt: "Segura de si, e errada" },
    },
    {
      covers: ["data", "ai-rules"],
      title: { en: "What stays out of the prompt", pt: "O que fica fora do prompt" },
    },
    { covers: ["review"], title: { en: "Check before you send", pt: "Confira antes de enviar" } },
    {
      covers: ["agents", "decisions"],
      title: { en: "When a person has to decide", pt: "Quando uma pessoa precisa decidir" },
    },
  ],
  name: { en: "AI at work", pt: "IA no trabalho" },
  needs: [
    {
      id: "aiTools",
      words: {
        en: "Which AI tools people may use, and what for",
        pt: "Quais ferramentas de IA as pessoas podem usar, e para quê",
      },
    },
    {
      id: "contacts",
      words: { en: "Who to ask when in doubt", pt: "Quem procurar em caso de dúvida" },
    },
  ],
  notice: [],
  offeredIn: [],
  online: {
    from: [],
    words: { en: "Yes. No law asks for a format.", pt: "Sim. Nenhuma lei pede um formato." },
  },
  places: [{ country: "BR" }],
  proof: {
    keep: [],
    shows: [],
    words: {
      en: "No law asks for one. Keep the date, what was taught and who took it.",
      pt: "Nenhuma lei pede. Guarde a data, o que foi ensinado e quem participou.",
    },
  },
  subject: "aiAtWork",
  texts: [CERT_AI, LGPD],
  time: { minimum: [], words: { en: "No law sets hours.", pt: "Nenhuma lei define horas." } },
  when: {
    again: [],
    first: [],
    onChange: [],
    words: {
      en: "The company decides. No law sets a date.",
      pt: "A empresa decide. Nenhuma lei define um prazo.",
    },
  },
  who: {
    conditions: [],
    from: [leaflet("Respeite as regras da empresa para uso de IA")],
    people: { en: "Whoever uses AI at work", pt: "Quem usa IA no trabalho" },
    words: {
      en: "No law in Brazil orders training on AI. Data protection law still applies to everything people type into it.",
      pt: "Nenhuma lei no Brasil obriga um treinamento sobre IA. A LGPD continua valendo para os dados pessoais que as pessoas digitam nela.",
    },
  },
};
