import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { CA_ALCOHOL, DE_ALCOHOL, OR_ALCOHOL, WA_ALCOHOL } from "./new-texts";
import { CALIFORNIA, DELAWARE, OREGON, WASHINGTON_STATE } from "./places";

const california = (article: string) => ({ article, text: CA_ALCOHOL.id });
const delaware = (article: string) => ({ article, text: DE_ALCOHOL.id });
const washington = (article: string) => ({ article, text: WA_ALCOHOL.id });
const oregon = { article: "How to get a permit", text: OR_ALCOHOL.id };

export const usAlcohol: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [california("(a)"), delaware("§ 1203 and § 1204"), oregon, washington("(2)")],
      id: "course",
      words: {
        en: "Checking age, noticing who has had too much, and saying no",
        es: "Comprobar la edad, notar quién bebió de más, y decir que no",
      },
    },
    {
      by: "company",
      from: [california("(b)(1)"), washington("(2)")],
      id: "permits",
      keptAs: "record",
      todo: { en: "Keep everybody’s permit", es: "Guardar el permiso de cada persona" },
      words: {
        en: "Everybody’s permit or certificate, ready for an inspection",
        es: "El permiso o certificado de cada persona, a mano para una inspección",
      },
    },
  ],
  id: "us-alcohol",
  languages: ["es"],
  name: { en: "Serving alcohol", es: "Servir alcohol" },
  online: {
    from: [california("(a)"), oregon],
    words: {
      en: "Often, from a school the state approved, since it’s their certificate that counts.",
      es: "A menudo, con una escuela aprobada por el estado, porque lo que cuenta es su certificado.",
    },
  },
  places: [CALIFORNIA, DELAWARE, OREGON, WASHINGTON_STATE],
  subject: "alcohol",
  texts: [CA_ALCOHOL, DE_ALCOHOL, OR_ALCOHOL, WA_ALCOHOL],
  when: {
    again: [{ for: { places: [WASHINGTON_STATE] }, from: [washington("(3)")], months: 60 }],
    first: [
      { countedFrom: "newRole", days: 0, for: { places: [OREGON] }, from: [oregon] },
      {
        countedFrom: "newRole",
        days: 60,
        for: { places: [CALIFORNIA, WASHINGTON_STATE] },
        from: [california("(a)(2)"), washington("(2)(d)")],
      },
    ],
    words: {
      en: "Within 60 days in California and Washington State. In Oregon, before serving the first drink. Washington’s permit lasts 5 years. Ask when the others run out.",
      es: "En 60 días en California y el estado de Washington. En Oregon, antes de servir la primera bebida. El permiso de Washington dura 5 años. Pregunta cuándo vencen los otros.",
    },
  },
  who: {
    conditions: [{ work: ["alcohol"] }],
    from: [california("(a)"), delaware("§ 1203"), oregon, washington("(1) and (2)")],
    people: { en: "Whoever serves alcohol", es: "Quien sirve alcohol" },
    words: {
      en: "Bars, restaurants and other places that serve alcohol in California, Delaware, Oregon and Washington State. Delaware’s law reaches shops that sell it too.",
      es: "Bares, restaurantes y otros lugares que sirven alcohol en California, Delaware, Oregon y el estado de Washington. La ley de Delaware también alcanza a las tiendas que lo venden.",
    },
  },
});
