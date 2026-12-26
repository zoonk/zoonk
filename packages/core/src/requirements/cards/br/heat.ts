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
        en: "What makes heat dangerous, the signs that somebody is ill from it, and who to tell",
        pt: "O que deixa o calor perigoso, os sinais de que alguém passou mal e a quem avisar",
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
      from: [heat("4.1.1")],
      id: "water",
      todo: { en: "Have cool water at hand", pt: "Ter água fresca à mão" },
      words: {
        en: "Cool drinking water, or the heaviest work at cooler times, when it’s hotter than the rule’s table",
        pt: "Água fresca para beber, ou o trabalho mais pesado nas horas mais frescas, quando o calor passa da tabela da norma",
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
          months: "companySets",
          words: {
            en: "Every year, when your own plan against risks (PGR) says this training is needed.",
            pt: "Todo ano, quando o seu programa de riscos (PGR) diz que esse treinamento é preciso.",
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
  proof: { keepFor: [silent(NR_9)], keeps: [silent(NR_9)] },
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
