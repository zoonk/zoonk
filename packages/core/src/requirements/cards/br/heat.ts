import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { NR_COST, NR_COST_TEXTS, NR_TRAINING_STARTS } from "./nr-training";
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
        en: "What makes heat dangerous, the signs and treatment of its illnesses, and who to tell",
        pt: "O que deixa o calor perigoso, os sinais e o tratamento de quem passa mal, e a quem avisar",
      },
    },
    {
      by: "person",
      from: [heat("3.1.1, d a f")],
      id: "here",
      who: { en: "Somebody who knows the place", pt: "Alguém que conheça o lugar" },
      words: {
        en: "What your company does about the heat, and what to do in an emergency",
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
        en: "What to do, and what’s needed, when the heat makes somebody ill",
        pt: "O que fazer, e o que é preciso ter, quando alguém passa mal de calor",
      },
    },
    {
      by: "company",
      from: [heat("4.1.1"), heat("4.2.2")],
      id: "water",
      todo: { en: "Act when it’s too hot", pt: "Agir quando o calor passa do nível" },
      words: {
        en: "Above the rule’s action level, one of its measures, such as cool water at hand. Above its limit, a corrective one too",
        pt: "Acima do nível de ação da norma, uma das medidas dela, como água fresca à mão. Acima do limite, também uma medida corretiva",
      },
    },
    {
      by: "company",
      from: [heat("4.1.2")],
      id: "clothes",
      todo: { en: "Give clothes made for the heat", pt: "Dar roupa própria para o calor" },
      words: {
        en: "Indoors or near artificial heat, above the action level: work clothes that fit it",
        pt: "Em lugar fechado ou perto de fonte artificial de calor, acima do nível de ação: roupa de trabalho adequada",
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
            en: "Only when your own prevention measures call for it.",
            pt: "Só quando as suas medidas de prevenção pedem.",
          },
        },
      ],
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "1.7.1.2.1", text: NR_1.id }],
          kind: "says",
          limits: [{ days: 0 }],
          words: { en: "If there’s that yearly training.", pt: "Quando há o treinamento anual." },
        },
      ],
      from: [heat("2.1 e 3.1")],
      holds: [silent(NR_9)],
      id: "in-the-heat",
      lasts: [silent(NR_9)],
      starts: NR_TRAINING_STARTS,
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
  work: ["heat"],
});
