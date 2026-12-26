import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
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
  lasts: [NOT_READ],
  places: [SAO_PAULO],
  starts: [SILENT_THERE],
} satisfies Partial<LawWithoutCourse["groups"][number]>;

export const brWomenAtRisk: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      for: THERE,
      from: [decree("art. 5º, parágrafo único"), COURSE],
      id: "sao-paulo",
      words: {
        en: "Noticing harassment of a woman, what consent is, and how to help her. The state has a course of its own on it, “Não se Cale”",
        pt: "Perceber o assédio a uma mulher, o que é consentimento e como ajudar. O estado tem um curso próprio sobre isso, o “Não se Cale”",
      },
    },
    {
      by: "lesson",
      for: { groups: ["protocol"] },
      from: [national("art. 6º, I")],
      id: "protocol",
      words: {
        en: "The “Não é Não” protocol, for nightclubs and shows that sell alcohol",
        pt: "O protocolo “Não é Não”, em casas noturnas e shows com venda de bebida alcoólica",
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
      from: [national("art. 6º, II"), national("art. 2º")],
      id: "national-sign",
      todo: {
        en: "Show how to ask for help, and the phones",
        pt: "Mostrar como pedir ajuda, com os telefones",
      },
      words: {
        en: "In nightclubs and shows that sell alcohol: how to ask for help, and the phones of the police and of Ligue 180, where people see them",
        pt: "Em casas noturnas e shows com venda de bebida alcoólica: como pedir ajuda, e os telefones da Polícia Militar e do Ligue 180, em lugar visível",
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
        en: "The penalties of the consumer law, such as a fine.",
        pt: "As sanções do Código de Defesa do Consumidor, como multa.",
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
        en: "Everybody who works at a bar, restaurant, nightclub or event",
        pt: "Todo mundo que trabalha em bar, restaurante, casa noturna ou evento",
      },
    },
    {
      ...STATE_COURSE,
      again: [{ from: [decree("art. 5º, II")], kind: "says", months: 12 }],
      from: [decree("art. 5º, II"), decree("art. 6º, § 1º")],
      id: "helper",
      lasts: [
        {
          from: [COURSE],
          kind: "says",
          minutes: COURSE_MINUTES,
          words: { en: "In the state’s own course.", pt: "No curso do próprio estado." },
        },
      ],
      who: {
        en: "Who helps the woman: at least one person at every hour",
        pt: "Quem ajuda a mulher: pelo menos uma pessoa em cada horário",
      },
    },
    {
      again: [silent(LEI_14786)],
      first: [silent(LEI_14786)],
      from: [national("art. 2º"), national("art. 6º, I")],
      holds: [silent(LEI_14786)],
      id: "protocol",
      lasts: [silent(LEI_14786)],
      starts: [silent(LEI_14786)],
      who: {
        en: "In nightclubs, indoor music shows and other shows that sell alcohol, at least one person",
        pt: "Em casas noturnas, espetáculos musicais em lugar fechado e shows que vendem bebida alcoólica, pelo menos uma pessoa",
      },
    },
  ],
  id: "br-women-at-risk",
  inPlace: [
    {
      place: SAO_PAULO,
      who: {
        en: "Bars, restaurants, nightclubs, event venues and organizers, and the like. A bakery with tables may be one: the law says “similar activity” and doesn’t explain it. Nightclubs, indoor music shows and other shows that sell alcohol follow a national law too.",
        pt: "Bares, restaurantes, casas noturnas, casas e organização de eventos e parecidos. Padaria com mesas pode entrar: a lei fala em “atividade similar” e não explica. Casas noturnas, espetáculos musicais em lugar fechado e shows que vendem bebida alcoólica seguem também uma lei nacional.",
      },
    },
  ],
  languages: ["pt"],
  name: {
    en: "Women at risk in bars and nightclubs",
    pt: "Mulheres em risco em bares e casas noturnas",
  },
  online: [
    {
      for: THERE,
      from: [decree("art. 5º, parágrafo único"), decree("disposição transitória")],
      kind: "says",
      words: {
        en: "The state decides how the training is, and has a platform of its own for it. A course of ours doesn’t take its place.",
        pt: "É o estado que decide como a capacitação é feita, e ele tem uma plataforma própria para isso. Um curso nosso não substitui o dele.",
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
    leavesOut: [
      {
        from: [{ article: "art. 2º", text: LEI_14786.id }],
        quote:
          "O disposto nesta Lei não se aplica a cultos nem a outros eventos realizados em locais de natureza religiosa",
        words: {
          en: "Worship and events at religious places",
          pt: "Cultos e eventos em locais religiosos",
        },
      },
    ],
    words: {
      en: "Nightclubs, indoor music shows and other shows that sell alcohol. Your state can have a law of its own, for bars and restaurants too, and we haven’t read it.",
      pt: "Casas noturnas, espetáculos musicais em lugar fechado e shows que vendem bebida alcoólica. Seu estado pode ter uma lei própria, também para bares e restaurantes, e não lemos essa lei.",
    },
  },
  work: ["nightlife", "restaurantOrBar"],
});
