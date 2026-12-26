import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { CALIFORNIA, DELAWARE, OREGON, WASHINGTON_STATE } from "./places";
import { CA_ALCOHOL } from "./texts/california-customers";
import { DE_ALCOHOL } from "./texts/east";
import { WA_ALCOHOL } from "./texts/washington";
import { OR_ALCOHOL } from "./texts/west-and-midwest";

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
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [
        {
          for: { places: [WASHINGTON_STATE] },
          from: [washington("(3)")],
          kind: "says",
          months: 60,
        },
        { kind: "notRead" },
      ],
      first: [
        {
          countedFrom: "newRole",
          for: { places: [OREGON] },
          from: [oregon],
          kind: "says",
          limits: [{ days: 0 }],
        },
        {
          countedFrom: "newRole",
          for: { places: [CALIFORNIA, WASHINGTON_STATE] },
          from: [california("(a)(2)"), washington("(2)(d)")],
          kind: "says",
          limits: [{ days: 60 }],
        },
        { kind: "notRead" },
      ],
      from: [california("(a)"), delaware("§ 1203"), oregon, washington("(1) and (2)")],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["alcohol"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever serves alcohol", es: "Quien sirve alcohol" },
    },
  ],
  id: "us-alcohol",
  languages: ["es"],
  name: { en: "Serving alcohol", es: "Servir alcohol" },
  online: [
    {
      from: [california("(a)"), oregon],
      kind: "says",
      words: {
        en: "Often, from a school the state approved, since it’s their certificate that counts.",
        es: "A menudo, con una escuela aprobada por el estado, porque lo que cuenta es su certificado.",
      },
    },
  ],
  places: [CALIFORNIA, DELAWARE, OREGON, WASHINGTON_STATE],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "alcohol",
  texts: [CA_ALCOHOL, DE_ALCOHOL, OR_ALCOHOL, WA_ALCOHOL],
  who: {
    from: [california("(a)"), delaware("§ 1203"), oregon, washington("(1) and (2)")],
    words: {
      en: "Bars, restaurants and other places that serve alcohol in California, Delaware, Oregon and Washington State. Delaware’s law reaches shops that sell it too.",
      es: "Bares, restaurantes y otros lugares que sirven alcohol en California, Delaware, Oregon y el estado de Washington. La ley de Delaware también alcanza a las tiendas que lo venden.",
    },
  },
});
