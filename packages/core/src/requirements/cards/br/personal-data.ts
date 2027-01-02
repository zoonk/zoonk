import { type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import { ANPD_INCIDENTS, ANPD_SMALL_AGENTS, LGPD } from "./texts/data";

const source = (article: string) => ({ article, text: LGPD.id });

const GUIDANCE = source("art. 41, § 2º, III");

export const brPersonalData: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [GUIDANCE, source("art. 5º, I e II")],
      id: "what-is-personal",
      words: {
        en: "What personal data is, and which data is sensitive",
        pt: "O que são dados pessoais, e quais são sensíveis",
      },
    },
    {
      by: "lesson",
      from: [GUIDANCE, source("art. 6º, I a III, e art. 7º")],
      id: "only-what-is-needed",
      words: {
        en: "Asking only for what’s needed, for a reason the person knows",
        pt: "Pedir só o necessário, por um motivo que a pessoa conhece",
      },
    },
    {
      by: "lesson",
      from: [GUIDANCE, source("art. 46 e 47")],
      id: "keep-safe",
      words: {
        en: "Keeping data safe, even after the work is done",
        pt: "Proteger os dados, mesmo depois que o trabalho acaba",
      },
    },
    {
      by: "lesson",
      from: [
        GUIDANCE,
        source("art. 18 e 19"),
        { article: "art. 14, I", text: ANPD_SMALL_AGENTS.id },
        { article: "art. 14, III", text: ANPD_SMALL_AGENTS.id },
      ],
      id: "requests",
      words: {
        en: "What to do when somebody asks about their own data, and the 15 days to answer in full, or twice that for a small company with the easier rules",
        pt: "O que fazer quando alguém pede os próprios dados, e os 15 dias para a resposta completa, ou o dobro na empresa pequena que tem regras mais simples",
      },
    },
    {
      by: "lesson",
      from: [GUIDANCE, source("art. 48"), { article: "art. 6º e 9º", text: ANPD_INCIDENTS.id }],
      id: "leaks",
      words: {
        en: "What to do when data leaks: tell somebody right away",
        pt: "O que fazer quando dados vazam: avisar na hora",
      },
    },
    {
      by: "company",
      from: [
        source("art. 41, caput e § 1º"),
        { article: "art. 3º e 11", text: ANPD_SMALL_AGENTS.id },
      ],
      id: "data-officer",
      keptAs: "part",
      todo: {
        en: "Put somebody in charge of personal data",
        pt: "Escolher quem cuida dos dados pessoais",
      },
      words: {
        en: "Somebody in charge of personal data, with a public contact. A small company with the easier rules may offer just the contact",
        pt: "Alguém encarregado dos dados pessoais, com contato público. A empresa pequena que tem regras mais simples pode oferecer só o canal de contato",
      },
    },
    {
      by: "company",
      from: [
        source("art. 48"),
        { article: "art. 6º e 9º", text: ANPD_INCIDENTS.id },
        { article: "art. 3º e art. 14, II", text: ANPD_SMALL_AGENTS.id },
      ],
      id: "report-leaks",
      todo: { en: "Know who to tell about a leak", pt: "Saber a quem avisar de um vazamento" },
      words: {
        en: "Telling the data protection agency and the people affected within 3 working days of learning of it, or 6 for a small company with the easier rules, when a leak can seriously harm them",
        pt: "Aviso à ANPD e às pessoas afetadas em até 3 dias úteis depois de saber, ou 6 para a empresa pequena que tem regras mais simples, quando o vazamento pode causar risco ou dano relevante",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [silent(LGPD)],
  check: [],
  cost: [
    {
      from: [source("art. 52")],
      kind: "says",
      words: {
        en: "For breaking this law: a warning, or a fine of up to 2% of what the company makes in Brazil, up to R$ 50 million for each violation.",
        pt: "Para quem descumpre a lei: advertência, ou multa de até 2% do faturamento no Brasil, no máximo R$ 50 milhões por infração.",
      },
    },
  ],
  groups: [
    {
      again: [{ kind: "silent", read: [LGPD.id] }],
      first: [{ kind: "silent", read: [LGPD.id] }],
      from: [source("art. 3º, art. 5º, X, e art. 41, § 2º, III")],
      holds: [silent(LGPD)],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "silent", read: [LGPD.id] }],
      starts: [silent(LGPD)],
      who: {
        en: "Employees and contractors",
        pt: "Quem trabalha na empresa, terceirizados também",
      },
    },
  ],
  id: "br-personal-data",
  languages: ["pt"],
  lessons: [
    {
      covers: ["what-is-personal"],
      picture: "id badge",
      title: { en: "This is personal data", pt: "Isto é dado pessoal" },
    },
    {
      covers: ["only-what-is-needed"],
      picture: "application form",
      title: { en: "Ask only for what you need", pt: "Peça só o que precisa" },
    },
    {
      covers: ["keep-safe"],
      picture: "padlock",
      title: { en: "Store it, send it, delete it", pt: "Guardar, enviar e apagar" },
    },
    {
      covers: ["requests", "data-officer"],
      picture: "speech bubble",
      title: { en: "“What do you know about me?”", pt: "“O que vocês sabem sobre mim?”" },
    },
    {
      covers: ["leaks", "report-leaks"],
      picture: "water drop",
      title: { en: "It leaked. Now what?", pt: "Vazou. E agora?" },
    },
  ],
  name: { en: "LGPD: Personal data every day", pt: "LGPD: Dados pessoais no dia a dia" },
  needs: [
    {
      id: "dataOfficer",
      words: {
        en: "Who’s in charge of personal data, and their contact",
        pt: "Quem é o encarregado dos dados pessoais, e o contato",
      },
    },
    {
      id: "reportingChannel",
      words: {
        en: "Who to tell right away about a leak",
        pt: "Quem avisar na hora quando algo vaza",
      },
    },
  ],
  notice: [],
  offeredIn: [],
  online: [{ kind: "silent", read: [LGPD.id] }],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [{ kind: "silent", read: [LGPD.id] }],
    keeps: [{ kind: "silent", read: [LGPD.id] }],
  },
  subject: "customerData",
  texts: [LGPD, ANPD_SMALL_AGENTS, ANPD_INCIDENTS],
  who: {
    from: [
      { article: "art. 4º", text: ANPD_SMALL_AGENTS.id },
      source("art. 3º, art. 5º, X, e art. 41, § 2º, III"),
      { article: "art. 3º e 11", text: ANPD_SMALL_AGENTS.id },
    ],
    words: {
      en: "Every company that keeps data about people, customers or its own team. Whoever is in charge of the data has to guide everybody who works there, and the law doesn’t ask for a course. Most small companies have easier rules, such as not having to put somebody in charge, unless their use of data is high risk, such as a machine that decides who gets credit. They all have to protect the data.",
      pt: "Toda empresa que guarda dados de pessoas, sejam clientes ou a própria equipe. Quem é encarregado dos dados precisa orientar todo mundo que trabalha nela, e a lei não pede um curso. A maioria das empresas pequenas tem regras mais simples, como não precisar de um encarregado, a não ser que faça um uso de alto risco, como um sistema que decide quem recebe crédito. Proteger os dados, todas precisam.",
    },
  },
};
