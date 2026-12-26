import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { DOT_HAZMAT } from "./texts/federal";

const source = (article: string) => ({ article, text: DOT_HAZMAT.id });

export const usDangerousGoods: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("(a)(1), (3) and (4)")],
      id: "course",
      words: {
        en: "Knowing them by their labels, staying safe with them, and noticing a security threat",
        es: "Reconocerlos por sus etiquetas, trabajar sin riesgo y notar una amenaza",
      },
    },
    {
      by: "person",
      from: [source("(a)(2)")],
      id: "job",
      who: { en: "Somebody who knows the job", es: "Alguien que conoce el trabajo" },
      words: {
        en: "The part each person does: packing, labeling, loading or driving",
        es: "La parte de cada persona: empacar, etiquetar, cargar o conducir",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ from: [source("(c)(2)")], kind: "says", months: 36 }],
      first: [
        { countedFrom: "newRole", from: [source("(c)(1)")], kind: "says", limits: [{ days: 90 }] },
      ],
      from: [source("(a)")],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["dangerousGoods"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever packs, labels or ships them", es: "Quien los empaca, etiqueta o envía" },
    },
  ],
  id: "us-dangerous-goods",
  languages: ["es"],
  name: { en: "Shipping dangerous goods", es: "Envío de materiales peligrosos" },
  online: [{ kind: "notRead" }],
  places: [{ country: "US" }],
  proof: {
    keepFor: [{ after: "training", from: [source("(d)")], kind: "says", years: 3 }],
    keeps: [
      {
        fields: ["courseMaterial", "date", "instructors", "personName"],
        from: [source("(d)")],
        kind: "says",
        words: {
          en: "Each person’s name, the day of the last training, what was used to teach it, who taught it and that they were tested. For 3 years, and 90 days after somebody leaves.",
          es: "El nombre, el día de la última capacitación, el material, quién la dio y que hubo una prueba. Durante 3 años, y 90 días después de que alguien se va.",
        },
      },
    ],
  },
  subject: "dangerousGoods",
  texts: [DOT_HAZMAT],
  who: {
    from: [source("(a)")],
    words: {
      en: "Every company that ships dangerous goods. Lithium batteries, paint, perfume and strong cleaners can be among them.",
      es: "Toda empresa que envía materiales peligrosos. Baterías de litio, pintura, perfume y limpiadores fuertes pueden serlo.",
    },
  },
});
