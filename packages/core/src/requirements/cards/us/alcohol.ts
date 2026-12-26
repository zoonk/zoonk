import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { CALIFORNIA, DELAWARE, ILLINOIS, OREGON, WASHINGTON_STATE } from "./places";
import { CA_ALCOHOL, CA_ALCOHOL_ANSWERS, CA_ALCOHOL_PROGRAM } from "./texts/california-customers";
import { DE_ALCOHOL } from "./texts/east";
import { WA_ALCOHOL } from "./texts/washington";
import { IL_ALCOHOL, IL_ALCOHOL_CARDS, OR_ALCOHOL } from "./texts/west-and-midwest";

type Group = LawWithoutCourse["groups"][number];

const FIRST: Group["first"] = [
  {
    countedFrom: "newRole",
    for: { places: [OREGON] },
    from: [{ article: "How to get a permit", text: OR_ALCOHOL.id }],
    kind: "says",
    limits: [{ days: 0 }],
  },
  {
    countedFrom: "firstDay",
    for: { places: [CALIFORNIA, WASHINGTON_STATE] },
    from: [
      { article: "(a)(2)", text: CA_ALCOHOL.id },
      { article: "Who and how long", text: CA_ALCOHOL_PROGRAM.id },
      { article: "(2)(d)", text: WA_ALCOHOL.id },
    ],
    kind: "says",
    limits: [{ days: 60 }],
  },
  {
    countedFrom: "firstDay",
    for: { places: [ILLINOIS] },
    from: [{ article: "Bartending", text: IL_ALCOHOL.id }],
    kind: "says",
    limits: [{ days: 120 }],
  },
  NOT_READ,
];

const HOLDS: Group["holds"] = [
  {
    for: { places: [CALIFORNIA, ILLINOIS] },
    from: [
      { article: "Who and how long", text: CA_ALCOHOL_PROGRAM.id },
      { article: "BASSET Requirements", text: IL_ALCOHOL_CARDS.id },
    ],
    kind: "says",
    months: 36,
  },
  {
    for: { places: [WASHINGTON_STATE] },
    from: [{ article: "(3)", text: WA_ALCOHOL.id }],
    kind: "says",
    months: 60,
  },
  NOT_READ,
];

export const usAlcohol: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        { article: "(a)", text: CA_ALCOHOL.id },
        { article: "§ 1204", text: DE_ALCOHOL.id },
        { article: "Bartending", text: IL_ALCOHOL.id },
        { article: "How to get a permit", text: OR_ALCOHOL.id },
        { article: "(2)(d)", text: WA_ALCOHOL.id },
      ],
      id: "course",
      words: {
        en: "What alcohol does to people, checking age, noticing who has had too much, and saying no",
        es: "Qué hace el alcohol, comprobar la edad, notar quién bebió de más, y decir que no",
      },
    },
    {
      by: "person",
      for: { places: [CALIFORNIA] },
      from: [{ article: "The exam", text: CA_ALCOHOL_ANSWERS.id }],
      id: "exam",
      who: {
        en: "California’s alcohol department, online",
        es: "El departamento de alcohol de California, en línea",
      },
      words: {
        en: "The state’s exam, within 30 days of the course",
        es: "El examen del estado, en los 30 días después del curso",
      },
    },
    {
      by: "company",
      from: [{ article: "(b)(1)", text: CA_ALCOHOL.id }],
      id: "permits",
      todo: { en: "Keep everybody’s permit", es: "Guardar el permiso de cada persona" },
      words: {
        en: "Everybody’s permit or certificate, ready for an inspection",
        es: "El permiso o certificado de cada persona, a mano para una inspección",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [NOT_READ],
      first: FIRST,
      from: [
        { article: "(a)", text: CA_ALCOHOL.id },
        { article: "§ 1203(a)", text: DE_ALCOHOL.id },
        { article: "Bartending", text: IL_ALCOHOL.id },
        { article: "(2)(d)", text: WA_ALCOHOL.id },
      ],
      holds: HOLDS,
      id: "servers",
      lasts: [NOT_READ],
      starts: [NOT_READ],
      who: {
        en: "Whoever serves, mixes or sells it, or checks age, at the door too",
        es: "Quien lo sirve, mezcla o vende, o comprueba la edad, también en la puerta",
      },
    },
    {
      again: [NOT_READ],
      first: FIRST,
      from: [
        { article: "Who and how long", text: CA_ALCOHOL_PROGRAM.id },
        { article: "§ 1203(a)", text: DE_ALCOHOL.id },
        { article: "§ 1203(a), the owner", text: DE_ALCOHOL.id },
        { article: "(1)", text: WA_ALCOHOL.id },
      ],
      holds: HOLDS,
      id: "managers",
      lasts: [NOT_READ],
      leads: true,
      places: [CALIFORNIA, DELAWARE, WASHINGTON_STATE],
      starts: [NOT_READ],
      who: { en: "Whoever leads them", es: "Quien supervisa a esa gente" },
    },
    {
      again: [NOT_READ],
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "(2)(f)", text: WA_ALCOHOL.id }],
          kind: "says",
          limits: [{ days: 0 }],
          words: {
            en: "With a class 12 permit, from a course that covers deliveries.",
            es: "Con un permiso de clase 12, de un curso que incluye entregas.",
          },
        },
      ],
      from: [{ article: "(2)(f)", text: WA_ALCOHOL.id }],
      holds: HOLDS,
      id: "deliverers",
      lasts: [NOT_READ],
      places: [WASHINGTON_STATE],
      starts: [NOT_READ],
      who: { en: "Whoever delivers it to customers", es: "Quien lo entrega a clientes" },
    },
  ],
  id: "us-alcohol",
  inPlace: [
    {
      place: CALIFORNIA,
      who: {
        en: "Bars, restaurants and other places where people drink it.",
        es: "Bares, restaurantes y otros lugares donde la gente lo bebe.",
      },
    },
    {
      place: DELAWARE,
      who: {
        en: "Bars, restaurants and other places where people drink it, and shops that sell it.",
        es: "Bares, restaurantes y otros lugares donde la gente lo bebe, y las tiendas que lo venden.",
      },
    },
    {
      place: ILLINOIS,
      who: {
        en: "Bars, restaurants and shops that sell it. We read what the state’s liquor commission says, and not the law itself.",
        es: "Bares, restaurantes y tiendas que lo venden. Leímos lo que dice la comisión de licores del estado, y no la ley misma.",
      },
    },
    {
      place: OREGON,
      who: {
        en: "Bars, restaurants and other places where people drink it.",
        es: "Bares, restaurantes y otros lugares donde la gente lo bebe.",
      },
    },
    {
      place: WASHINGTON_STATE,
      who: {
        en: "Bars, restaurants and other places where people drink it.",
        es: "Bares, restaurantes y otros lugares donde la gente lo bebe.",
      },
    },
  ],
  languages: ["es"],
  name: { en: "Serving alcohol", es: "Servir alcohol" },
  online: [
    {
      for: { places: [CALIFORNIA] },
      from: [{ article: "The exam", text: CA_ALCOHOL_ANSWERS.id }],
      kind: "says",
      words: {
        en: "Yes, from a school the state approved, and then its exam. A course of ours wouldn’t count.",
        es: "Sí, con una escuela aprobada por el estado, y luego su examen. Un curso nuestro no contaría.",
      },
    },
    NOT_READ,
  ],
  places: [CALIFORNIA, DELAWARE, ILLINOIS, OREGON, WASHINGTON_STATE],
  proof: {
    keepFor: [NOT_READ],
    keeps: [
      {
        fields: [],
        for: { places: [CALIFORNIA] },
        from: [{ article: "(b)(1)", text: CA_ALCOHOL.id }],
        kind: "says",
        words: {
          en: "Everybody’s certificate, where an inspector can see it.",
          es: "El certificado de cada persona, donde un inspector pueda verlo.",
        },
      },
      NOT_READ,
    ],
  },
  subject: "alcohol",
  texts: [
    CA_ALCOHOL,
    CA_ALCOHOL_PROGRAM,
    CA_ALCOHOL_ANSWERS,
    DE_ALCOHOL,
    IL_ALCOHOL,
    IL_ALCOHOL_CARDS,
    OR_ALCOHOL,
    WA_ALCOHOL,
  ],
  who: {
    from: [
      { article: "(a)", text: CA_ALCOHOL.id },
      { article: "§ 1202(d)", text: DE_ALCOHOL.id },
      { article: "§ 1203(a)", text: DE_ALCOHOL.id },
      { article: "Bartending", text: IL_ALCOHOL.id },
      { article: "How to get a permit", text: OR_ALCOHOL.id },
      { article: "(1)", text: WA_ALCOHOL.id },
      { article: "(2)(d)", text: WA_ALCOHOL.id },
    ],
    leavesOut: [
      {
        for: { places: [DELAWARE] },
        from: [{ article: "§ 1202(d)", text: DE_ALCOHOL.id }],
        words: {
          en: "In Delaware, whoever has been there under 30 days or works under 10 hours a week",
          es: "En Delaware, quien lleva menos de 30 días o trabaja menos de 10 horas por semana",
        },
      },
    ],
    words: {
      en: "Bars, restaurants and other places where people drink it in California, Delaware, Illinois, Oregon and Washington State. Shops that sell it have rules of their own, and in Delaware and Illinois they’re in too. For Illinois we read what its liquor commission says, and not the law itself.",
      es: "Bares, restaurantes y otros lugares donde la gente lo bebe en California, Delaware, Illinois, Oregon y el estado de Washington. Las tiendas que lo venden tienen sus propias normas, y en Delaware e Illinois también entran. De Illinois leímos lo que dice su comisión de licores, y no la ley misma.",
    },
  },
  work: ["alcohol"],
});
