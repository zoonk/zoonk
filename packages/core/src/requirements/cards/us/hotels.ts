import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { CA_HOTELS, FL_HOTELS, MD_HOTELS, MN_HOTELS, NY_HOTELS, VA_HOTELS } from "./new-texts";
import { CALIFORNIA, FLORIDA, MARYLAND, MINNESOTA, NEW_YORK, VIRGINIA } from "./places";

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
  id: "us-hotels",
  languages: ["es"],
  name: { en: "Human trafficking, for hotels", es: "Trata de personas, para hoteles" },
  online: {
    from: [virginia("B"), florida("(2)")],
    words: {
      en: "Ask your state: some accept only courses they approved, so a course of ours may not count.",
      es: "Pregunta en tu estado: algunos solo aceptan cursos que aprobaron, así que uno nuestro puede no contar.",
    },
  },
  places: [CALIFORNIA, FLORIDA, MARYLAND, MINNESOTA, NEW_YORK, VIRGINIA],
  subject: "hotelTrafficking",
  texts: [CA_HOTELS, FL_HOTELS, MD_HOTELS, MN_HOTELS, NY_HOTELS, VA_HOTELS],
  time: {
    minimum: [{ for: { places: [CALIFORNIA] }, from: [california("(b)(1)")], minutes: 20 }],
    words: {
      en: "20 minutes in California. We found no length for the others.",
      es: "20 minutos en California. No encontramos una duración para los otros.",
    },
  },
  when: {
    again: [
      { for: { places: [CALIFORNIA] }, from: [california("(b)(2)")], months: 24 },
      {
        for: { places: [FLORIDA, MINNESOTA] },
        from: [florida("(1)(a)"), minnesota("subdivision 2(a)")],
        months: 12,
      },
    ],
    first: [
      {
        countedFrom: "newRole",
        days: 181,
        for: { places: [CALIFORNIA] },
        from: [california("(b)(1)")],
      },
      {
        countedFrom: "newRole",
        days: 60,
        for: { places: [FLORIDA, NEW_YORK] },
        from: [florida("(1)(a)"), newYork("(1)")],
      },
      {
        countedFrom: "firstDay",
        days: 90,
        for: { places: [MARYLAND, MINNESOTA] },
        from: [maryland, minnesota("subdivision 2(a)")],
      },
    ],
    words: {
      en: "Within 60 days in Florida and New York, 90 in Maryland and Minnesota, 6 months in California. Again every year in Florida and Minnesota, every 2 years in California.",
      es: "En 60 días en Florida y Nueva York, 90 en Maryland y Minnesota, 6 meses en California. Otra vez cada año en Florida y Minnesota, y cada 2 años en California.",
    },
  },
  who: {
    conditions: [{ work: ["hotel"] }],
    from: [
      california("(a) and (b)"),
      florida("(1)(a)"),
      maryland,
      minnesota("subdivision 2(a)"),
      newYork("(1)"),
      virginia("B"),
    ],
    people: { en: "Hotel and motel staff", es: "El personal del hotel o motel" },
    words: {
      en: "Hotels and motels in California, Florida, Maryland, Minnesota, New York and Virginia. In Maryland, from 4 rooms.",
      es: "Hoteles y moteles de California, Florida, Maryland, Minnesota, Nueva York y Virginia. En Maryland, desde 4 habitaciones.",
    },
  },
});
