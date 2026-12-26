import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { WASHINGTON_STATE } from "./places";
import { WA_ISOLATED } from "./texts/washington";

const source = (article: string) => ({ article, text: WA_ISOLATED.id });

export const usLoneWorkersWashington: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("(1)(b)")],
      id: "course",
      words: {
        en: "Preventing sexual assault and harassment, and protecting whoever reports it",
        es: "Prevenir la agresión y el acoso sexual, y proteger a quien denuncia",
      },
    },
    {
      by: "company",
      from: [source("(1)(a) and (d)")],
      id: "button",
      todo: { en: "Give each one a panic button", es: "Dar a cada persona un botón de pánico" },
      words: {
        en: "A written policy, and a panic button for each person who works alone",
        es: "Una política por escrito, y un botón de pánico para cada persona que trabaja a solas",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "silent", read: [WA_ISOLATED.id] }],
      first: [{ kind: "notRead" }],
      from: [source("(1) and (4)")],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["hotel", "retail", "cleansBuildings"], is: { hasLoneWorkers: true } }],
      starts: [{ kind: "notRead" }],
      who: {
        en: "Managers, and whoever works alone",
        es: "Quien supervisa, y quien trabaja a solas",
      },
    },
  ],
  id: "us-lone-workers-washington",
  languages: ["es"],
  name: {
    en: "Harassment: people who work alone, Washington State",
    es: "Acoso: personas que trabajan a solas, estado de Washington",
  },
  online: [{ kind: "notRead" }],
  places: [WASHINGTON_STATE],
  proof: {
    keepFor: [{ kind: "notRead" }],
    keeps: [
      {
        fields: [],
        from: [source("(1) and (4)")],
        kind: "says",
        words: {
          en: "Proof that each manager and each person who works alone took it. The state’s labor department can ask for it.",
          es: "La prueba de que participó cada supervisor y cada persona que trabaja a solas. El departamento laboral del estado puede pedirla.",
        },
      },
    ],
  },
  subject: "loneWorkers",
  texts: [WA_ISOLATED],
  who: {
    from: [source("(1) and (4)")],
    words: {
      en: "Hotels, shops, security and cleaning companies in Washington State where somebody works alone.",
      es: "Hoteles, tiendas y empresas de seguridad o limpieza del estado de Washington donde alguien trabaja a solas.",
    },
  },
});
