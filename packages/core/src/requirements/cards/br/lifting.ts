import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { NR_COST, NR_COST_TEXTS } from "./nr-training";
import { NR_17 } from "./texts/work-places";
import { NR_1 } from "./texts/work-rules";

const METHODS = [{ article: "17.5.5", text: NR_17.id }];

export const brLifting: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: METHODS,
      id: "methods",
      who: { en: "Somebody who knows how to do it", pt: "Alguém que saiba fazer" },
      words: {
        en: "How to lift, carry and put down a load",
        pt: "Como levantar, carregar e soltar uma carga",
      },
    },
    {
      by: "company",
      from: [
        { article: "17.5.1 e 17.5.1.1", text: NR_17.id },
        { article: "17.5.4", text: NR_17.id },
      ],
      id: "lighter",
      todo: { en: "Make the loads lighter to move", pt: "Deixar a carga mais fácil de mover" },
      words: {
        en: "No load that could hurt somebody, and less for women and minors. For whoever carries often: carts, lighter boxes, shorter ways, or other work or a break at least every 2 hours",
        pt: "Nenhuma carga que possa machucar, e menos peso para mulheres e menores de idade. Para quem carrega sempre: carrinho, caixa menor, caminho mais curto, ou outra tarefa ou pausa pelo menos a cada 2 horas",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [silent(NR_17)],
  cost: NR_COST,
  groups: [
    {
      again: [silent(NR_17)],
      first: [silent(NR_17)],
      from: METHODS,
      holds: [silent(NR_17)],
      id: "lifters",
      lasts: [silent(NR_17)],
      starts: [silent(NR_17)],
      who: {
        en: "Whoever carries loads by hand as part of the job",
        pt: "Quem carrega peso à mão no dia a dia do trabalho",
      },
    },
  ],
  id: "br-lifting",
  languages: ["pt"],
  name: { en: "NR-17: Lifting and carrying", pt: "NR-17: Levantar e carregar peso" },
  online: [silent(NR_17)],
  places: [{ country: "BR" }],
  proof: { keepFor: [silent(NR_17)], keeps: [silent(NR_17)] },
  subject: "lifting",
  texts: [NR_17, NR_1, ...NR_COST_TEXTS],
  who: {
    from: [...METHODS, { article: "17.5.6", text: NR_17.id }],
    leavesOut: [
      {
        from: [{ article: "17.5.6", text: NR_17.id }],
        words: { en: "Moving people, such as patients", pt: "Mover pessoas, como pacientes" },
      },
    ],
    words: {
      en: "Every company where somebody carries loads by hand, not just once in a while. The rule asks for guidance, not for a course.",
      pt: "Toda empresa em que alguém carrega peso à mão, e não só de vez em quando. A norma pede orientação, não um curso.",
    },
  },
  work: ["lifting"],
});
