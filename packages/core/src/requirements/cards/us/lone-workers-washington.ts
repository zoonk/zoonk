import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { WASHINGTON_STATE } from "./places";
import { WA_ISOLATED } from "./texts/washington";

const LONE: LawWithoutCourse["groups"][number]["reaches"] = [
  { does: ["cleansBuildings", "guards", "hotel", "retail"], is: { hasLoneWorkers: true } },
];

export const usLoneWorkersWashington: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "(1)(b)", text: WA_ISOLATED.id }],
      id: "course",
      words: {
        en: "Preventing sexual harassment, assault and discrimination, and how whoever reports it is protected",
        es: "Cómo prevenir el acoso, la agresión y la discriminación sexual, y cómo se protege a quien denuncia",
      },
    },
    {
      by: "person",
      from: [{ article: "(1)(b)", text: WA_ISOLATED.id }],
      id: "button",
      who: { en: "Somebody who knows your buttons", es: "Alguien que conoce tus botones" },
      words: {
        en: "Using the panic button, and for managers, answering it",
        es: "Usar el botón de pánico y, para quien supervisa, responderlo",
      },
    },
    {
      by: "company",
      from: [{ article: "(1)(a) and (d)", text: WA_ISOLATED.id }],
      id: "policy",
      todo: { en: "Give each of them a panic button", es: "Dar un botón de pánico a cada persona" },
      words: {
        en: "A policy on sexual harassment, and a panic button for each of them. Licensed guard companies are out of the button",
        es: "Una política sobre acoso sexual, y un botón de pánico para cada persona. Las empresas de seguridad con licencia quedan fuera del botón",
      },
    },
    {
      by: "company",
      from: [{ article: "(1)(c)", text: WA_ISOLATED.id }],
      id: "help",
      todo: { en: "Hand out the list of who helps", es: "Repartir la lista de quién ayuda" },
      words: {
        en: "A list of where they can get help: the federal and state offices and local groups",
        es: "Una lista de dónde pueden pedir ayuda: las oficinas federal y estatal y grupos locales",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      from: [{ article: "(1)(a) and (d)", text: WA_ISOLATED.id }],
      kind: "says",
      words: { en: "Your policy on sexual harassment", es: "Tu política sobre acoso sexual" },
    },
  ],
  cost: [NOT_READ],
  groups: [
    {
      again: [silent(WA_ISOLATED)],
      first: [silent(WA_ISOLATED)],
      from: [{ article: "(1) and (4)", text: WA_ISOLATED.id }],
      holds: [NOT_READ],
      id: "alone",
      lasts: [silent(WA_ISOLATED)],
      reaches: LONE,
      starts: [silent(WA_ISOLATED)],
      who: {
        en: "Cleaners, guards, housekeepers and room service who work alone",
        es: "Limpieza, seguridad, habitaciones y servicio al cuarto que trabajan sin compañía",
      },
    },
    {
      again: [silent(WA_ISOLATED)],
      first: [silent(WA_ISOLATED)],
      from: [{ article: "(1)(b) and (4)(b)", text: WA_ISOLATED.id }],
      holds: [NOT_READ],
      id: "managers",
      lasts: [silent(WA_ISOLATED)],
      leads: true,
      reaches: LONE,
      starts: [silent(WA_ISOLATED)],
      who: { en: "Whoever leads people", es: "Quien tiene gente a cargo" },
    },
  ],
  id: "us-lone-workers-washington",
  languages: ["es"],
  name: {
    en: "Harassment: people who work alone, Washington State",
    es: "Acoso: personas que trabajan a solas, estado de Washington",
  },
  online: [silent(WA_ISOLATED)],
  places: [WASHINGTON_STATE],
  proof: {
    keepFor: [silent(WA_ISOLATED)],
    keeps: [
      {
        fields: ["personName", "date"],
        from: [{ article: "(1)(e)", text: WA_ISOLATED.id }],
        kind: "says",
        words: {
          en: "Proof that each of them took it. The state’s labor department can ask for it.",
          es: "Constancia de que cada persona la tomó. El departamento de trabajo del estado puede pedirla.",
        },
      },
      {
        fields: [],
        from: [{ article: "(1)(d)", text: WA_ISOLATED.id }],
        kind: "says",
        words: {
          en: "A record of the panic buttons you bought and how they’re used.",
          es: "Un registro de los botones de pánico que compraste y cómo se usan.",
        },
      },
    ],
  },
  subject: "loneWorkers",
  texts: [WA_ISOLATED],
  who: {
    from: [
      { article: "(1) and (4)", text: WA_ISOLATED.id },
      { article: "(4), an isolated employee", text: WA_ISOLATED.id },
    ],
    words: {
      en: "Hotels, shops, security and cleaning companies in Washington State where a cleaner, a guard, a housekeeper or room service works where two coworkers can’t come at once without being called, or alone half the time or more. A cashier alone isn’t one of them.",
      es: "Hoteles, tiendas y empresas de seguridad y limpieza del estado de Washington donde alguien de limpieza, seguridad, habitaciones o servicio al cuarto trabaja donde dos colegas no pueden llegar enseguida sin que les llamen, o a solas la mitad del tiempo o más. Una persona sola en la caja no cuenta.",
    },
  },
});
