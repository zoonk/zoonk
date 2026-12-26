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
        en: "Noticing harassment of a woman, helping her, and what the place has to do",
        pt: "Perceber o assédio a uma mulher, ajudar, e o que o lugar tem que fazer",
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
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [
        {
          for: { places: [{ country: "BR", region: "SP" }] },
          from: [
            { article: "art. 1º", text: SP_LEI_17635.id },
            { article: "art. 5º", text: SP_DECRETO_67856.id },
          ],
          kind: "says",
          months: 12,
        },
        { kind: "silent", read: [SP_LEI_17635.id] },
      ],
      first: [{ kind: "notRead" }],
      from: [
        { article: "art. 1º", text: SP_LEI_17635.id },
        { article: "art. 2º e 6º", text: LEI_14786.id },
      ],
      holds: [{ kind: "notRead" }],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "notRead" }],
      reaches: [
        { does: ["restaurantOrBar", "nightlife"], places: [{ country: "BR", region: "SP" }] },
        { does: ["nightlife"] },
      ],
      starts: [{ kind: "notRead" }],
      who: {
        en: "Everybody in bars and restaurants in São Paulo. In nightclubs and shows, at least one person",
        pt: "Todo mundo em bares e restaurantes de São Paulo. Em casas noturnas e shows, pelo menos uma pessoa",
      },
    },
  ],
  id: "br-women-at-risk",
  languages: ["pt"],
  name: {
    en: "Women at risk in bars and nightclubs",
    pt: "Mulheres em risco em bares e casas noturnas",
  },
  online: [{ kind: "notRead" }],
  places: [{ country: "BR" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "womenAtRisk",
  texts: [SP_LEI_17635, SP_DECRETO_67856, LEI_14786],
  who: {
    from: [
      { article: "art. 1º", text: SP_LEI_17635.id },
      { article: "art. 2º e 6º", text: LEI_14786.id },
    ],
    words: {
      en: "Bars, restaurants and nightclubs in the State of São Paulo. In all of Brazil, nightclubs and indoor shows that sell alcohol. Other states can have laws of their own, and we haven’t read them.",
      pt: "Bares, restaurantes e casas noturnas do Estado de São Paulo. No Brasil todo, casas noturnas e shows em lugar fechado que vendem bebida alcoólica. Outros estados podem ter leis próprias, e não lemos essas leis.",
    },
  },
});
