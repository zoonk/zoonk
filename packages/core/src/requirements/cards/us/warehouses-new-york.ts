import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NEW_YORK } from "./places";
import { NY_WAREHOUSES, NY_WAREHOUSE_SIZES } from "./texts/new-york-work";

const source = (article: string) => ({ article, text: NY_WAREHOUSES.id });

export const usWarehousesNewYork: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("(4)")],
      id: "course",
      words: {
        en: "The first signs of a back or joint injury, what causes it, and how to lift, carry and pause",
        es: "Las primeras señales de una lesión de espalda o articulaciones, qué la causa, y cómo cargar y hacer pausas",
      },
    },
    {
      by: "company",
      everyMonths: 12,
      from: [source("(2)")],
      id: "evaluation",
      todo: { en: "Review how people work", es: "Revisar cómo trabaja la gente" },
      words: {
        en: "A written look at each kind of job, reviewed every year",
        es: "Una evaluación por escrito de cada tipo de trabajo, revisada cada año",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ from: [source("(4)")], kind: "says", months: 12 }],
      first: [{ kind: "notRead" }],
      from: [source("(1) and (4)"), { article: "(4) and (7)", text: NY_WAREHOUSE_SIZES.id }],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [
        { count: { min: 100, of: "inWorkplace" }, does: ["warehouse"] },
        { count: { min: 1000, of: "inState" }, does: ["warehouse"] },
      ],
      starts: [{ kind: "notRead" }],
      who: {
        en: "Whoever moves goods by hand, and their supervisors",
        es: "Quien mueve mercancía a mano, y quien supervisa",
      },
    },
  ],
  id: "us-warehouses-new-york",
  languages: ["es"],
  name: { en: "Lifting in a warehouse, New York", es: "Levantar cargas en un almacén, Nueva York" },
  offeredIn: [{ from: [source("(4)")], languages: ["personsOwn"] }],
  online: [{ kind: "notRead" }],
  places: [NEW_YORK],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "lifting",
  texts: [NY_WAREHOUSES, NY_WAREHOUSE_SIZES],
  who: {
    from: [source("(1) and (4)"), { article: "(4) and (7)", text: NY_WAREHOUSE_SIZES.id }],
    words: {
      en: "Companies in New York with 100 people or more in one warehouse, or 1,000 in all their warehouses in the state.",
      es: "Empresas de Nueva York con 100 personas o más en un almacén, o 1000 en todos sus almacenes del estado.",
    },
  },
});
