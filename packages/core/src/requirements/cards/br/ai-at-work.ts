import { type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import { CERT_AI, LGPD } from "./texts/data";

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
        en: "Decisions about people: whoever is affected can ask for a review of one made only by a machine",
        pt: "Decisões sobre pessoas: quem é afetado pode pedir a revisão de uma decisão tomada só por um sistema",
      },
    },
    {
      by: "company",
      from: [leaflet("Respeite as regras da empresa para uso de IA")],
      id: "ai-rules",
      keptAs: "part",
      todo: {
        en: "Say which AI tools people may use",
        pt: "Dizer quais ferramentas de IA podem ser usadas",
      },
      words: {
        en: "Your rules: which AI tools people may use, and what for",
        pt: "Suas regras: quais ferramentas de IA as pessoas podem usar, e para quê",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "goodPractice",
  before: [silent(CERT_AI)],
  check: [],
  cost: [silent(CERT_AI)],
  groups: [
    {
      again: [{ kind: "silent", read: [CERT_AI.id] }],
      first: [{ kind: "silent", read: [CERT_AI.id] }],
      from: [
        leaflet("Respeite as regras da empresa para uso de IA"),
        { article: "art. 1º e 6º", text: LGPD.id },
      ],
      holds: [silent(CERT_AI)],
      id: "them",
      lasts: [{ kind: "silent", read: [CERT_AI.id] }],
      starts: [silent(CERT_AI)],
      who: { en: "Whoever uses AI at work", pt: "Quem usa IA no trabalho" },
    },
  ],
  id: "br-ai-at-work",
  languages: ["pt"],
  lessons: [
    {
      covers: ["limits"],
      picture: "dice",
      title: { en: "Sure of itself, and wrong", pt: "Segura de si, e errada" },
    },
    {
      covers: ["data", "ai-rules"],
      picture: "padlock",
      title: { en: "What stays out of the prompt", pt: "O que fica fora do prompt" },
    },
    {
      covers: ["review"],
      picture: "magnifying glass",
      title: { en: "Check before you send", pt: "Confira antes de enviar" },
    },
    {
      covers: ["agents", "decisions"],
      picture: "forked path",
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
  online: [{ kind: "silent", read: [CERT_AI.id] }],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [{ kind: "silent", read: [CERT_AI.id] }],
    keeps: [{ kind: "silent", read: [CERT_AI.id] }],
  },
  subject: "aiAtWork",
  texts: [CERT_AI, LGPD],
  who: {
    from: [
      leaflet("Respeite as regras da empresa para uso de IA"),
      { article: "art. 1º e 6º", text: LGPD.id },
    ],
    words: {
      en: "We found no law in Brazil that orders training on AI. Data protection law still applies to the personal data people type into it.",
      pt: "Não encontramos uma lei no Brasil que obrigue um treinamento sobre IA. A LGPD continua valendo para os dados pessoais que as pessoas digitam nela.",
    },
  },
};
