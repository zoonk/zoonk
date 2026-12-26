import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { CALIFORNIA, FLORIDA, MARYLAND, MINNESOTA, NEW_YORK, VIRGINIA } from "./places";
import { CA_HOTELS } from "./texts/california-customers";
import { MD_HOTELS, VA_HOTELS } from "./texts/east";
import { NY_HOTELS } from "./texts/new-york";
import { FL_HOTELS } from "./texts/south";
import { MN_HOTELS } from "./texts/west-and-midwest";

const california = (article: string) => ({ article, text: CA_HOTELS.id });
const florida = (article: string) => ({ article, text: FL_HOTELS.id });
const minnesota = (article: string) => ({ article, text: MN_HOTELS.id });
const newYork = (article: string) => ({ article, text: NY_HOTELS.id });
const virginia = (article: string) => ({ article, text: VA_HOTELS.id });
const maryland = { article: "Training requirements", text: MD_HOTELS.id };

export const usHotels: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        california("(c)"),
        florida("(2)"),
        maryland,
        minnesota("subdivision 2(c)"),
        newYork("(1)"),
        virginia("B"),
      ],
      id: "course",
      words: {
        en: "Noticing human trafficking in a hotel, and who to tell",
        es: "Notar la trata de personas en un hotel, y a quién avisar",
      },
    },
    {
      by: "company",
      for: { places: [FLORIDA, MARYLAND, MINNESOTA, NEW_YORK] },
      from: [florida("(1)(a)"), maryland, minnesota("subdivision 2(a)"), newYork("(1)")],
      id: "record",
      keptAs: "record",
      todo: { en: "Keep who took it", es: "Guardar quién la tomó" },
      words: { en: "A record of who took it", es: "Un registro de quién la tomó" },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [
        { for: { places: [CALIFORNIA] }, from: [california("(b)(2)")], kind: "says", months: 24 },
        {
          for: { places: [FLORIDA, MINNESOTA] },
          from: [florida("(1)(a)"), minnesota("subdivision 2(a)")],
          kind: "says",
          months: 12,
        },
        { kind: "notRead" },
      ],
      first: [
        {
          countedFrom: "newRole",
          for: { places: [CALIFORNIA] },
          from: [california("(b)(1)")],
          kind: "says",
          limits: [{ months: 6 }],
        },
        {
          countedFrom: "newRole",
          for: { places: [FLORIDA, NEW_YORK] },
          from: [florida("(1)(a)"), newYork("(1)")],
          kind: "says",
          limits: [{ days: 60 }],
        },
        {
          countedFrom: "firstDay",
          for: { places: [MARYLAND, MINNESOTA] },
          from: [maryland, minnesota("subdivision 2(a)")],
          kind: "says",
          limits: [{ days: 90 }],
        },
        { kind: "notRead" },
      ],
      from: [
        california("(a) and (b)"),
        florida("(1)(a)"),
        maryland,
        minnesota("subdivision 2(a)"),
        newYork("(1)"),
        virginia("B"),
      ],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [
        { for: { places: [CALIFORNIA] }, from: [california("(b)(1)")], kind: "says", minutes: 20 },
        { kind: "silent", read: [CA_HOTELS.id] },
      ],
      reaches: [{ does: ["hotel"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Hotel and motel staff", es: "El personal del hotel o motel" },
    },
  ],
  id: "us-hotels",
  languages: ["es"],
  name: { en: "Human trafficking, for hotels", es: "Trata de personas, para hoteles" },
  online: [
    {
      from: [virginia("B"), florida("(2)")],
      kind: "says",
      words: {
        en: "Ask your state: some accept only courses they approved, so a course of ours may not count.",
        es: "Pregunta en tu estado: algunos solo aceptan cursos que aprobaron, así que uno nuestro puede no contar.",
      },
    },
  ],
  places: [CALIFORNIA, FLORIDA, MARYLAND, MINNESOTA, NEW_YORK, VIRGINIA],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "hotelTrafficking",
  texts: [CA_HOTELS, FL_HOTELS, MD_HOTELS, MN_HOTELS, NY_HOTELS, VA_HOTELS],
  who: {
    from: [
      california("(a) and (b)"),
      florida("(1)(a)"),
      maryland,
      minnesota("subdivision 2(a)"),
      newYork("(1)"),
      virginia("B"),
    ],
    words: {
      en: "Hotels and motels in California, Florida, Maryland, Minnesota, New York and Virginia. In Maryland, from 4 rooms.",
      es: "Hoteles y moteles de California, Florida, Maryland, Minnesota, Nueva York y Virginia. En Maryland, desde 4 habitaciones.",
    },
  },
});
