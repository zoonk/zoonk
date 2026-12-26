import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { hotelGroups } from "./hotels-groups";
import { HOTELS_IN_PLACE } from "./hotels-in-place";
import { CALIFORNIA, FLORIDA, MARYLAND, MINNESOTA, NEW_YORK, TEXAS, VIRGINIA } from "./places";
import { CA_HOTELS } from "./texts/california-customers";
import { MD_HOTELS, VA_HOTELS } from "./texts/east";
import { NY_HOTELS } from "./texts/new-york";
import { FL_HOTELS, TX_HOTELS } from "./texts/south";
import { MN_HOTELS } from "./texts/west-and-midwest";

export const usHotels: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        { article: "(c)", text: CA_HOTELS.id },
        { article: "(2)", text: FL_HOTELS.id },
        { article: "Training requirements", text: MD_HOTELS.id },
        { article: "subdivision 2(c)", text: MN_HOTELS.id },
        { article: "(1)(c)", text: NY_HOTELS.id },
        { article: "114.0051(a)(5)", text: TX_HOTELS.id },
        { article: "(B)", text: VA_HOTELS.id },
      ],
      id: "course",
      words: {
        en: "Noticing human trafficking in a hotel, and who to tell",
        es: "Notar la trata de personas en un hotel, y a quién avisar",
      },
    },
    {
      by: "company",
      for: { places: [FLORIDA, TEXAS] },
      from: [
        { article: "(1)(b)", text: FL_HOTELS.id },
        { article: "(1)(c)", text: FL_HOTELS.id },
        { article: "114.0053", text: TX_HOTELS.id },
      ],
      id: "procedure",
      todo: { en: "Post the state’s sign", es: "Colgar el cartel del estado" },
      words: {
        en: "A way to report it, and the state’s sign where staff can see it",
        es: "Una forma de avisar, y el cartel del estado donde el personal lo vea",
      },
    },
    {
      by: "company",
      for: { places: [MINNESOTA] },
      from: [{ article: "subdivision 2(b)", text: MN_HOTELS.id }],
      id: "campaign",
      todo: {
        en: "Remind your staff during the year",
        es: "Recordárselo al personal durante el año",
      },
      words: {
        en: "Reminders about it all year, beside the training",
        es: "Recordatorios sobre el tema todo el año, además de la capacitación",
      },
    },
    {
      by: "company",
      everyMonths: 12,
      for: { places: [MARYLAND] },
      from: [{ article: "Certification", text: MD_HOTELS.id }],
      id: "certify",
      todo: { en: "Send Maryland’s form", es: "Enviar el formulario de Maryland" },
      words: {
        en: "Telling Maryland’s labor department every year that everybody took it",
        es: "Avisar cada año al departamento de trabajo de Maryland que todos la tomaron",
      },
    },
    {
      by: "company",
      everyMonths: 12,
      for: { places: [MINNESOTA] },
      from: [{ article: "subdivision 2(a), every year", text: MN_HOTELS.id }],
      id: "certify-in-files",
      todo: { en: "Note who took it this year", es: "Anotar quién la tomó este año" },
      words: {
        en: "Noting every year, in a list or in each person’s file, that they took it",
        es: "Anotar cada año, en una lista o en el expediente de cada persona, que la tomó",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [
    {
      for: { places: [FLORIDA] },
      from: [{ article: "(3)", text: FL_HOTELS.id }],
      kind: "says",
      words: {
        en: "Florida fines $2,000 a day. The first time, not if you assure it in writing that everything will be corrected within 45 days of its notice.",
        es: "Florida multa con 2,000 dólares por día. La primera vez no, si aseguras por escrito que todo se corregirá en los 45 días después de su aviso.",
      },
    },
    NOT_READ,
  ],
  groups: hotelGroups,
  id: "us-hotels",
  inPlace: HOTELS_IN_PLACE,
  languages: ["es"],
  name: { en: "Human trafficking, for hotels", es: "Trata de personas, para hoteles" },
  online: [
    {
      for: { places: [NEW_YORK] },
      from: [
        { article: "(1)(b), how", text: NY_HOTELS.id },
        { article: "(1)(f)", text: NY_HOTELS.id },
      ],
      kind: "says",
      words: {
        en: "Yes, with a course the state approved, taken at the hotel in paid time.",
        es: "Sí, con un curso aprobado por el estado, en el hotel y en tiempo pagado.",
      },
    },
    {
      for: { places: [FLORIDA, TEXAS, VIRGINIA] },
      from: [
        { article: "(2)", text: FL_HOTELS.id },
        { article: "114.0051(a)(2)", text: TX_HOTELS.id },
        { article: "114.0051(b)", text: TX_HOTELS.id },
        { article: "(B)", text: VA_HOTELS.id },
      ],
      kind: "says",
      words: {
        en: "Yes, but only a course the state approved. One of ours wouldn’t count.",
        es: "Sí, pero solo con un curso aprobado por el estado. Uno nuestro no contaría.",
      },
    },
    {
      for: { places: [CALIFORNIA] },
      from: [{ article: "(b)(1)", text: CA_HOTELS.id }],
      kind: "says",
      words: {
        en: "Yes, when people answer and take part.",
        es: "Sí, si la gente responde y participa.",
      },
    },
    NOT_READ,
  ],
  places: [CALIFORNIA, FLORIDA, MARYLAND, MINNESOTA, NEW_YORK, TEXAS, VIRGINIA],
  proof: {
    keepFor: [
      {
        after: "leaving",
        for: { places: [NEW_YORK] },
        from: [{ article: "(2)", text: NY_HOTELS.id }],
        kind: "says",
        years: 1,
      },
      NOT_READ,
    ],
    keeps: [
      {
        fields: ["personName", "personSignature", "date"],
        for: { places: [FLORIDA] },
        from: [{ article: "(1)(a), the receipt", text: FL_HOTELS.id }],
        kind: "says",
        words: {
          en: "A receipt that each person signed and dated.",
          es: "Un recibo que cada persona firmó y fechó.",
        },
      },
      {
        fields: ["personName"],
        for: { places: [NEW_YORK] },
        from: [{ article: "(2)", text: NY_HOTELS.id }],
        kind: "says",
        words: {
          en: "A record that each of them took an approved training.",
          es: "Un registro de que cada persona tomó una capacitación aprobada.",
        },
      },
      {
        fields: ["personName"],
        for: { places: [TEXAS] },
        from: [{ article: "114.0052", text: TX_HOTELS.id }],
        kind: "says",
        words: {
          en: "Everybody’s certificate, whoever left included, ready within 72 hours when the state asks.",
          es: "El certificado de cada persona, también de quien ya no trabaja allí, listo en 72 horas si el estado lo pide.",
        },
      },
      {
        fields: ["personName"],
        for: { places: [MINNESOTA] },
        from: [{ article: "subdivision 2(a), every year", text: MN_HOTELS.id }],
        kind: "says",
        words: {
          en: "A list of who took it, or a note in each person’s file.",
          es: "Una lista de quién la tomó, o una nota en el expediente de cada persona.",
        },
      },
      NOT_READ,
    ],
  },
  subject: "hotelTrafficking",
  texts: [CA_HOTELS, FL_HOTELS, MD_HOTELS, MN_HOTELS, NY_HOTELS, TX_HOTELS, VA_HOTELS],
  who: {
    from: [
      { article: "(b)(1)", text: CA_HOTELS.id },
      { article: "(1)(a)", text: FL_HOTELS.id },
      { article: "Training requirements", text: MD_HOTELS.id },
      { article: "subdivision 2(a)", text: MN_HOTELS.id },
      { article: "subdivision 3", text: MN_HOTELS.id },
      { article: "(1)(a)", text: NY_HOTELS.id },
      { article: "(1)(b)", text: NY_HOTELS.id },
      { article: "114.0051(a)", text: TX_HOTELS.id },
      { article: "(A)", text: VA_HOTELS.id },
    ],
    leavesOut: [
      {
        for: { places: [MINNESOTA] },
        from: [{ article: "subdivision 3", text: MN_HOTELS.id }],
        words: {
          en: "In Minnesota, whoever only works in the restaurant or catering, or never meets guests or goes into their rooms",
          es: "En Minnesota, quien solo trabaja en el restaurante o los banquetes, o nunca trata con huéspedes ni entra en sus habitaciones",
        },
      },
      {
        for: { places: [NEW_YORK] },
        from: [{ article: "(1)(a)", text: NY_HOTELS.id }],
        words: {
          en: "In New York, a place with 5 rooms or fewer where the owner lives, or one the law treats as a home",
          es: "En Nueva York, un lugar de 5 habitaciones o menos donde vive el dueño, o uno que la ley trata como vivienda",
        },
      },
      {
        for: { places: [VIRGINIA] },
        from: [{ article: "(A)", text: VA_HOTELS.id }],
        quote: '"Hotel" does not include a short-term rental property',
        words: {
          en: "In Virginia, homes rented by the night",
          es: "En Virginia, casas rentadas por noche",
        },
      },
    ],
    line: [
      {
        for: { places: [MARYLAND] },
        words: { en: "Everybody, from 4 rooms", es: "Todos, desde 4 habitaciones" },
      },
      {
        for: { places: [TEXAS] },
        words: {
          en: "Everybody you employ yourself, from 11 rooms",
          es: "Todas las personas que empleas directamente, desde 11 habitaciones",
        },
      },
    ],
    words: {
      en: "Hotels and motels in California, Florida, Maryland, Minnesota, New York, Texas and Virginia. In Maryland from 4 rooms, in Texas from 11. In Virginia, every manager is in too.",
      es: "Hoteles y moteles de California, Florida, Maryland, Minnesota, Nueva York, Texas y Virginia. En Maryland desde 4 habitaciones, en Texas desde 11. En Virginia entra también todo gerente.",
    },
  },
  work: ["hotel"],
});
