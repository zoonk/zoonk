import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { NEW_YORK } from "./places";
import { NY_WAREHOUSES, NY_WAREHOUSE_ANSWERS, NY_WAREHOUSE_SIZES } from "./texts/new-york-work";

export const usWarehousesNewYork: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "(4)(a) to (c)", text: NY_WAREHOUSES.id }],
      id: "course",
      words: {
        en: "The first signs of injury from lifting, what causes it, and how to lower the risk, a slower pace included",
        es: "Las primeras señales de una lesión por cargar, qué la causa y cómo bajar el riesgo, también con un ritmo más lento",
      },
    },
    {
      by: "person",
      from: [{ article: "(4)(d)", text: NY_WAREHOUSES.id }],
      id: "your-program",
      who: { en: "Somebody who knows your program", es: "Alguien que conoce tu programa" },
      words: {
        en: "Your own program against injuries, and what your medical adviser says to do about one",
        es: "Tu propio programa contra lesiones, y qué hacer con una según tu asesor médico",
      },
    },
    {
      by: "lesson",
      from: [{ article: "(4)(e)", text: NY_WAREHOUSES.id }],
      id: "rights",
      words: {
        en: "Safety committees, and the right to report a danger or an injury",
        es: "Los comités de seguridad, y el derecho a avisar de un peligro o una lesión",
      },
    },
    {
      by: "person",
      from: [{ article: "(4)(f)", text: NY_WAREHOUSES.id }],
      id: "retaliation",
      who: { en: "Somebody who knows your program", es: "Alguien que conoce tu programa" },
      words: {
        en: "That nobody may be punished for it, what you do to a manager who does, and your rule against discrimination",
        es: "Que nadie puede sufrir un castigo por eso, qué haces con quien supervisa y lo hace, y tu regla contra la discriminación",
      },
    },
    {
      by: "company",
      from: [{ article: "Recordkeeping", text: NY_WAREHOUSE_ANSWERS.id }],
      id: "program-records",
      todo: {
        en: "Keep the program’s records for 3 years",
        es: "Guardar los registros del programa por 3 años",
      },
      words: {
        en: "The records of that program, and of how fast each person works, kept for 3 years",
        es: "Los registros de ese programa, y de la velocidad a la que trabaja cada persona, guardados por 3 años",
      },
    },
    {
      by: "company",
      from: [
        { article: "(1)", text: NY_WAREHOUSES.id },
        { article: "(2)", text: NY_WAREHOUSES.id },
      ],
      id: "evaluation",
      todo: {
        en: "Write your program against injuries",
        es: "Escribir tu programa contra lesiones",
      },
      words: {
        en: "A program against injuries, and somebody competent who looks at each kind of job in writing",
        es: "Un programa contra lesiones, y alguien competente que revise por escrito cada tipo de trabajo",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      from: [{ article: "(1)", text: NY_WAREHOUSES.id }],
      kind: "says",
      words: { en: "Your program against injuries", es: "Tu programa contra lesiones" },
    },
  ],
  cost: [NOT_READ],
  groups: [
    {
      again: [
        {
          from: [{ article: "(4)", text: NY_WAREHOUSES.id }],
          kind: "says",
          months: 12,
          words: {
            en: "In paid time, during normal hours.",
            es: "En tiempo pagado, en el horario normal.",
          },
        },
      ],
      first: [silent(NY_WAREHOUSES)],
      from: [{ article: "(4)", text: NY_WAREHOUSES.id }],
      holds: [NOT_READ],
      id: "handlers",
      lasts: [silent(NY_WAREHOUSES)],
      starts: [silent(NY_WAREHOUSES)],
      who: { en: "Whoever moves goods by hand", es: "Quien mueve mercancía a mano" },
    },
    {
      again: [
        {
          from: [{ article: "(4)", text: NY_WAREHOUSES.id }],
          kind: "says",
          months: 12,
          words: {
            en: "In paid time, during normal hours.",
            es: "En tiempo pagado, en el horario normal.",
          },
        },
      ],
      first: [silent(NY_WAREHOUSES)],
      from: [{ article: "(4)", text: NY_WAREHOUSES.id }],
      holds: [NOT_READ],
      id: "managers",
      lasts: [silent(NY_WAREHOUSES)],
      leads: true,
      starts: [silent(NY_WAREHOUSES)],
      who: { en: "Whoever leads them", es: "Quien supervisa a esa gente" },
    },
  ],
  id: "us-warehouses-new-york",
  languages: ["es"],
  name: { en: "Lifting in a warehouse, New York", es: "Levantar cargas en un almacén, Nueva York" },
  online: [silent(NY_WAREHOUSES)],
  places: [NEW_YORK],
  proof: { keepFor: [NOT_READ], keeps: [NOT_READ] },
  subject: "lifting",
  texts: [NY_WAREHOUSES, NY_WAREHOUSE_SIZES, NY_WAREHOUSE_ANSWERS],
  who: {
    from: [
      { article: "(2)", text: NY_WAREHOUSE_SIZES.id },
      { article: "(4)", text: NY_WAREHOUSE_SIZES.id },
      { article: "(6)", text: NY_WAREHOUSE_SIZES.id },
      { article: "(7)", text: NY_WAREHOUSE_SIZES.id },
    ],
    leavesOut: [
      {
        from: [{ article: "(2)", text: NY_WAREHOUSE_SIZES.id }],
        quote:
          '"employee" does not include a driver or courier to or from a warehouse distribution center.',
        words: {
          en: "Drivers who come and go, and whoever has no quota",
          es: "Choferes que van y vienen, y quien no tiene una cuota",
        },
      },
      {
        from: [{ article: "(7)", text: NY_WAREHOUSE_SIZES.id }],
        quote:
          "does not include four hundred ninety-three thousand one hundred thirty for farm product warehousing and storage",
        words: { en: "Farm warehouses", es: "Almacenes agrícolas" },
      },
    ],
    line: [
      {
        words: {
          en: "From 100 people in one warehouse, or 1,000 in the whole state",
          es: "Desde 100 personas en un almacén, o 1000 en todo el estado",
        },
      },
    ],
    words: {
      en: "Companies in New York with 100 people or more in one warehouse, or 1,000 in all their warehouses in the state, counting other companies of the same owner. It’s about people whose pace is measured. Wholesalers, online shops and couriers’ hubs are in.",
      es: "Empresas de Nueva York con 100 personas o más en un almacén, o 1,000 en todos sus almacenes del estado, contando otras empresas del mismo dueño. Se trata de gente a quien le miden el ritmo. Entran mayoristas, tiendas en línea y centros de mensajería.",
    },
  },
  work: ["warehouse"],
});
