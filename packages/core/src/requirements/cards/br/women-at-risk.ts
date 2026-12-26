import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { LEI_14786, SP_DECRETO_67856, SP_LEI_17635 } from "./new-texts";

export const brWomenAtRisk: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      for: { places: [{ country: "BR", region: "SP" }] },
      from: [
        { article: "art. 1º", text: SP_LEI_17635.id },
        { article: "art. 5º", text: SP_DECRETO_67856.id },
      ],
      id: "sao-paulo",
      words: {
        en: "In São Paulo: noticing harassment of a woman, helping her, and what the place has to do",
        pt: "Em São Paulo: perceber o assédio a uma mulher, ajudar, e o que o lugar tem que fazer",
      },
    },
    {
      by: "lesson",
      from: [{ article: "art. 6º, I", text: LEI_14786.id }],
      id: "protocol",
      words: {
        en: "The “Não é Não” protocol, for nightclubs and shows",
        pt: "O protocolo “Não é Não”, em casas noturnas e shows",
      },
    },
    {
      by: "company",
      from: [
        { article: "art. 1º, parágrafo único", text: SP_LEI_17635.id },
        { article: "art. 6º", text: LEI_14786.id },
      ],
      id: "sign",
      todo: { en: "Put up the sign that says who helps", pt: "Colocar o aviso que diz quem ajuda" },
      words: {
        en: "A sign everybody can see, saying who helps a woman at risk",
        pt: "Um aviso que todo mundo vê, dizendo quem ajuda a mulher em risco",
      },
    },
  ],

  id: "br-women-at-risk",
  languages: ["pt"],
  name: {
    en: "Women at risk in bars and nightclubs",
    pt: "Mulheres em risco em bares e casas noturnas",
  },

  places: [{ country: "BR" }],

  subject: "womenAtRisk",
  texts: [SP_LEI_17635, SP_DECRETO_67856, LEI_14786],

  when: {
    again: [
      {
        for: { places: [{ country: "BR", region: "SP" }] },
        from: [
          { article: "art. 1º", text: SP_LEI_17635.id },
          { article: "art. 5º", text: SP_DECRETO_67856.id },
        ],
        months: 12,
      },
    ],
    words: {
      en: "In São Paulo, every year. The national law gives no interval.",
      pt: "Em São Paulo, todo ano. A lei nacional não diz de quanto em quanto tempo.",
    },
  },
  who: {
    conditions: [
      { places: [{ country: "BR", region: "SP" }], work: ["restaurantOrBar", "nightlife"] },
      { work: ["nightlife"] },
    ],
    from: [
      { article: "art. 1º", text: SP_LEI_17635.id },
      { article: "art. 2º e 6º", text: LEI_14786.id },
    ],
    people: {
      en: "Everybody in bars and restaurants in São Paulo. In nightclubs and shows, at least one person",
      pt: "Todo mundo em bares e restaurantes de São Paulo. Em casas noturnas e shows, pelo menos uma pessoa",
    },
    words: {
      en: "Bars, restaurants and nightclubs in the State of São Paulo. In all of Brazil, nightclubs and indoor shows that sell alcohol. Other states can have laws of their own, and we haven’t read them.",
      pt: "Bares, restaurantes e casas noturnas do Estado de São Paulo. No Brasil todo, casas noturnas e shows em lugar fechado que vendem bebida alcoólica. Outros estados podem ter leis próprias, e não lemos essas leis.",
    },
  },
});
