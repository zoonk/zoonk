import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { NR_COST, NR_COST_TEXTS } from "./nr-training";
import { NR_9 } from "./texts/work-places";
import { NR_1 } from "./texts/work-rules";

const heat = (article: string) => ({ article: `Anexo III, ${article}`, text: NR_9.id });

export const brHeat: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [heat("3.1.1, a a c")],
      id: "signs",
      words: {
        en: "What makes heat dangerous, the signs that somebody is ill from it, how it’s treated and who to tell",
        pt: "O que deixa o calor perigoso, os sinais de que alguém passou mal, como tratar e a quem avisar",
      },
    },
    {
      by: "person",
      from: [heat("3.1.1, d a f")],
      id: "here",
      who: { en: "Somebody who knows the place", pt: "Alguém que conheça o lugar" },
      words: {
        en: "What your company does about the heat, and what to do in an emergency there",
        pt: "O que a empresa faz contra o calor, e o que fazer ali numa emergência",
      },
    },
    {
      by: "company",
      from: [heat("6.1")],
      id: "emergency",
      todo: {
        en: "Write what to do when somebody is ill from the heat",
        pt: "Escrever o que fazer quando alguém passa mal de calor",
      },
      words: {
        en: "What to do when somebody is ill from the heat, and what’s needed to care for them",
        pt: "O que fazer quando alguém passa mal de calor, e o que é preciso para atender a pessoa",
      },
    },
    {
      by: "company",
      from: [heat("4.1.1"), heat("4.2.2")],
      id: "water",
      todo: { en: "Have cool water at hand", pt: "Ter água fresca à mão" },
      words: {
        en: "Above the rule’s action level: cool water and a push to drink it, or the heaviest work at cooler times. Above its limit, the work has to change too",
        pt: "Acima do nível de ação da norma: água fresca e incentivo para beber, ou o trabalho mais pesado nas horas mais frescas. Acima do limite, é preciso mudar também o trabalho",
      },
    },
    {
      by: "company",
      from: [heat("4.1.2")],
      id: "clothes",
      todo: { en: "Give clothes made for the heat", pt: "Dar roupa própria para o calor" },
      words: {
        en: "By an oven or indoors, above that same level: work clothes that fit the heat",
        pt: "Perto do forno ou em lugar fechado, acima desse mesmo nível: roupa de trabalho adequada ao calor",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [silent(NR_9)],
  cost: NR_COST,
  groups: [
    {
      again: [
        {
          from: [heat("3.1.2")],
          kind: "says",
          months: 12,
          words: {
            en: "Only when your own prevention measures call for it. If not, the guidance is enough.",
            pt: "Só quando as suas medidas de prevenção pedem. Se não pedem, basta a orientação.",
          },
        },
      ],
      first: [silent(NR_9)],
      from: [heat("2.1 e 3.1")],
      holds: [silent(NR_9)],
      id: "in-the-heat",
      lasts: [silent(NR_9)],
      reaches: [{ does: ["heat"] }],
      starts: [silent(NR_9)],
      who: {
        en: "Whoever works in the heat, by an oven or under the sun",
        pt: "Quem trabalha no calor, perto do forno ou debaixo do sol",
      },
    },
  ],
  id: "br-heat",
  languages: ["pt"],
  name: { en: "NR-9: Working in the heat", pt: "NR-9: Trabalho no calor" },
  online: [silent(NR_9)],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [silent(NR_9, NR_1)],
    keeps: [
      {
        fields: [],
        from: [{ article: "1.7.1.1", text: NR_1.id }],
        kind: "says",
        words: {
          en: "For the yearly training, its certificate.",
          pt: "Do treinamento anual, o certificado.",
        },
      },
    ],
  },
  subject: "heat",
  texts: [NR_9, NR_1, ...NR_COST_TEXTS],
  who: {
    from: [heat("2.1 e 3.1"), heat("3.1.1")],
    words: {
      en: "Every company where the heat of the work can make somebody ill: ovens, stoves, laundries, or work under the sun.",
      pt: "Toda empresa em que o calor do trabalho pode fazer mal: forno, fogão, lavanderia ou trabalho debaixo do sol.",
    },
  },
});
