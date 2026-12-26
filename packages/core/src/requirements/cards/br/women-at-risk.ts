import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { SAO_PAULO } from "./places";
import { LEI_14786 } from "./texts/people-protection";
import { SP_DECRETO_67856, SP_LEI_17635, SP_WOMEN_COURSE } from "./texts/sao-paulo";

const COURSE_MINUTES = 900;

const law = (article: string) => ({ article, text: SP_LEI_17635.id });
const decree = (article: string) => ({ article, text: SP_DECRETO_67856.id });
const national = (article: string) => ({ article, text: LEI_14786.id });
const COURSE = { article: "15 horas", text: SP_WOMEN_COURSE.id };

const THERE = { places: [SAO_PAULO] };
const SILENT_THERE = silent(SP_LEI_17635, SP_DECRETO_67856);

const STATE_COURSE = {
  again: [{ from: [law("art. 1º"), decree("art. 5º, I")], kind: "says", months: 12 }],
  first: [SILENT_THERE],
  holds: [SILENT_THERE],
  lasts: [{ from: [COURSE], kind: "says", minutes: COURSE_MINUTES }],
  reaches: [{ does: ["restaurantOrBar", "nightlife"], places: [SAO_PAULO] }],
  starts: [SILENT_THERE],
} satisfies Partial<LawWithoutCourse["groups"][number]>;

export const brWomenAtRisk: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      for: THERE,
      from: [decree("art. 5º, parágrafo único"), COURSE],
      id: "sao-paulo",
      who: {
        en: "The state’s own course, “Não se Cale”, online and free",
        pt: "O curso do próprio estado, “Não se Cale”, online e de graça",
      },
      words: {
        en: "Noticing harassment of a woman, what consent is, and how to help her",
        pt: "Perceber o assédio a uma mulher, o que é consentimento, e como ajudar",
      },
    },
    {
      by: "lesson",
      for: { groups: ["protocol"] },
      from: [national("art. 6º, I")],
      id: "protocol",
      words: {
        en: "The “Não é Não” protocol, for nightclubs and shows",
        pt: "O protocolo “Não é Não”, em casas noturnas e shows",
      },
    },
    {
      by: "company",
      for: THERE,
      from: [law("art. 1º, parágrafo único"), decree("art. 4º, I e § 2º")],
      id: "sign",
      todo: { en: "Put up the sign that says who helps", pt: "Colocar o aviso que diz quem ajuda" },
      words: {
        en: "A sign everybody can see and one in each women’s bathroom, saying who helps a woman at risk",
        pt: "Um aviso que todo mundo veja, e um em cada banheiro feminino, dizendo quem ajuda a mulher em risco",
      },
    },
    {
      by: "company",
      for: THERE,
      from: [decree("art. 6º, § 1º")],
      id: "present",
      todo: {
        en: "Have a trained person there at all hours",
        pt: "Ter alguém treinado durante todo o funcionamento",
      },
      words: {
        en: "Somebody trained to help there all the time it’s open",
        pt: "Pelo menos uma pessoa treinada para ajudar durante todo o horário de funcionamento",
      },
    },
    {
      by: "company",
      for: { groups: ["protocol"] },
      from: [national("art. 6º, II")],
      id: "national-sign",
      todo: {
        en: "Show how to ask for help, and the phones",
        pt: "Mostrar como pedir ajuda, com os telefones",
      },
      words: {
        en: "In nightclubs and shows: how to ask for help, and the phones of the police and of Ligue 180, where people see them",
        pt: "Em casas noturnas e shows: como pedir ajuda, e os telefones da Polícia Militar e do Ligue 180, em lugar visível",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [silent(LEI_14786, SP_LEI_17635, SP_DECRETO_67856)],
  cost: [
    {
      for: THERE,
      from: [law("art. 3º")],
      kind: "says",
      words: {
        en: "In São Paulo, the penalties of the consumer law, such as a fine.",
        pt: "Em São Paulo, as sanções do Código de Defesa do Consumidor, como multa.",
      },
    },
    {
      from: [national("art. 10")],
      kind: "says",
      words: {
        en: "For nightclubs and shows, a warning and other penalties.",
        pt: "Para casas noturnas e shows, advertência e outras penalidades.",
      },
    },
  ],
  groups: [
    {
      ...STATE_COURSE,
      from: [law("art. 1º"), decree("art. 5º, I")],
      id: "everybody",
      isEveryone: true,
      who: {
        en: "In São Paulo, everybody who works at a bar, restaurant, nightclub or event",
        pt: "Em São Paulo, todo mundo que trabalha em bar, restaurante, casa noturna ou evento",
      },
    },
    {
      ...STATE_COURSE,
      again: [{ from: [decree("art. 5º, II")], kind: "says", months: 12 }],
      from: [decree("art. 5º, II"), decree("art. 6º, § 1º")],
      id: "helper",
      who: {
        en: "In São Paulo, who helps the woman: at least one person at every hour",
        pt: "Em São Paulo, quem ajuda a mulher: pelo menos uma pessoa em cada horário",
      },
    },
    {
      again: [silent(LEI_14786)],
      first: [silent(LEI_14786)],
      from: [national("art. 2º"), national("art. 6º, I")],
      holds: [silent(LEI_14786)],
      id: "protocol",
      lasts: [silent(LEI_14786)],
      reaches: [{ does: ["nightlife"] }],
      starts: [silent(LEI_14786)],
      who: {
        en: "In nightclubs and indoor shows with alcohol, at least one person",
        pt: "Em casas noturnas e shows com bebida alcoólica, pelo menos uma pessoa",
      },
    },
  ],
  id: "br-women-at-risk",
  languages: ["pt"],
  name: {
    en: "Women at risk in bars and nightclubs",
    pt: "Mulheres em risco em bares e casas noturnas",
  },
  online: [
    {
      for: THERE,
      from: [COURSE, decree("art. 5º, parágrafo único")],
      kind: "says",
      words: {
        en: "Yes: the state’s own course is online. The state decides how the training is, so a course of ours doesn’t take its place.",
        pt: "Sim: o curso do estado é online. É o estado que decide como a capacitação é feita, então um curso nosso não substitui o dele.",
      },
    },
    silent(LEI_14786),
  ],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [silent(LEI_14786, SP_LEI_17635, SP_DECRETO_67856)],
    keeps: [silent(LEI_14786, SP_LEI_17635, SP_DECRETO_67856)],
  },
  subject: "womenAtRisk",
  texts: [SP_LEI_17635, SP_DECRETO_67856, LEI_14786, SP_WOMEN_COURSE],
  who: {
    from: [law("art. 1º"), decree("art. 3º, II"), national("art. 2º")],
    words: {
      en: "In the State of São Paulo: bars, restaurants, nightclubs, event venues and organizers, and the like. In all of Brazil: nightclubs, indoor music shows and other shows that sell alcohol, except religious events. Other states can have laws of their own, and we haven’t read them.",
      pt: "No Estado de São Paulo: bares, restaurantes, casas noturnas, casas e organização de eventos e parecidos. No Brasil todo: casas noturnas, espetáculos musicais em lugar fechado e shows que vendem bebida alcoólica, menos eventos religiosos. Outros estados podem ter leis próprias, e não lemos essas leis.",
    },
  },
});
