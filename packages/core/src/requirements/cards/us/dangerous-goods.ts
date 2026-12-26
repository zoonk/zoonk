import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { DOT_HAZMAT } from "./texts/federal";

export const usDangerousGoods: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "(a)(1), (3) and (4)", text: DOT_HAZMAT.id }],
      id: "course",
      words: {
        en: "Knowing them by their labels, staying safe with them, and noticing a security threat",
        es: "Reconocerlos por sus etiquetas, trabajar sin riesgo y notar una amenaza",
      },
    },
    {
      by: "person",
      from: [{ article: "(a)(2)", text: DOT_HAZMAT.id }],
      id: "job",
      who: { en: "Somebody who knows the job", es: "Alguien que conoce el trabajo" },
      words: {
        en: "The part each person does: packing, labeling, loading or driving",
        es: "La parte de cada persona: empacar, etiquetar, cargar o conducir",
      },
    },
    {
      by: "person",
      from: [{ article: "(a)(5)", text: DOT_HAZMAT.id }],
      id: "security-plan",
      who: { en: "Somebody who knows the plan", es: "Alguien que conoce el plan" },
      words: {
        en: "Your security plan, if a rule makes you have one",
        es: "Tu plan de protección, si una norma te obliga a tener uno",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [{ from: [{ article: "(c)(2)", text: DOT_HAZMAT.id }], kind: "says", months: 36 }],
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "(c)(1)", text: DOT_HAZMAT.id }],
          kind: "says",
          limits: [{ days: 90 }],
          words: {
            en: "Until then, only with somebody trained supervising them directly.",
            es: "Hasta entonces, solo con la supervisión directa de alguien con la capacitación.",
          },
        },
      ],
      from: [{ article: "(a)(1), (3) and (4)", text: DOT_HAZMAT.id }],
      holds: [NOT_READ],
      id: "handlers",
      lasts: [silent(DOT_HAZMAT)],
      reaches: [{ does: ["dangerousGoods"] }],
      starts: [
        {
          from: [{ article: "(c)(1)", text: DOT_HAZMAT.id }],
          kind: "says",
          words: { en: "Somebody’s job changes", es: "Cambia el trabajo de alguien" },
        },
        {
          from: [{ article: "(c)(2)", text: DOT_HAZMAT.id }],
          kind: "says",
          words: {
            en: "Your security plan is revised, for whoever is trained in it: within 90 days of the day it starts",
            es: "Se revisa tu plan de seguridad, para quien se capacitó en él: en los 90 días desde que empieza",
          },
        },
      ],
      who: { en: "Whoever packs, labels or ships them", es: "Quien los empaca, etiqueta o envía" },
    },
  ],
  id: "us-dangerous-goods",
  languages: ["es"],
  name: { en: "Shipping dangerous goods", es: "Envío de materiales peligrosos" },
  online: [silent(DOT_HAZMAT)],
  places: [{ country: "US" }],
  proof: {
    keepFor: [
      {
        after: "leaving",
        days: 90,
        from: [{ article: "(d)", text: DOT_HAZMAT.id }],
        kind: "says",
        years: 0,
      },
      {
        after: "training",
        from: [{ article: "(d)", text: DOT_HAZMAT.id }],
        kind: "says",
        years: 3,
      },
    ],
    keeps: [
      {
        fields: ["courseMaterial", "date", "instructors", "personName"],
        from: [{ article: "(d)(1) to (5)", text: DOT_HAZMAT.id }],
        kind: "says",
        words: {
          en: "Each person’s name, the day of the last training, what was used to teach it, the name and address of who taught it, and that the person was trained and tested.",
          es: "El nombre de cada persona, el día de la última capacitación, el material, el nombre y la dirección de quien la dio, y que la persona se capacitó y pasó la prueba.",
        },
      },
    ],
  },
  subject: "dangerousGoods",
  texts: [DOT_HAZMAT],
  who: {
    from: [{ article: "(a)(1), (3) and (4)", text: DOT_HAZMAT.id }],
    words: {
      en: "Every company that ships dangerous goods. Lithium batteries, paint, perfume and strong cleaners can be among them.",
      es: "Toda empresa que envía materiales peligrosos. Baterías de litio, pintura, perfume y limpiadores fuertes pueden serlo.",
    },
  },
});
