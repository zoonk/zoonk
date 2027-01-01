import { type Requirement } from "../../requirement-contract";
import { NEW_YORK } from "./places";
import { NY_LABOR_27_E, NY_RETAIL_FAQ, NY_RETAIL_TRAINING } from "./texts/new-york-work";

const law = (article: string) => ({ article, text: NY_LABOR_27_E.id });
const answers = (article: string) => ({ article, text: NY_RETAIL_FAQ.id });
const statePage = (article: string) => ({ article, text: NY_RETAIL_TRAINING.id });

const BIG_CHAIN = {
  en: "500 or more people in shops, in the whole state",
  es: "500 personas o más en tiendas, en todo el estado",
};

export const usShopViolenceNewYork: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [law("3(a)(i)")],
      id: "the-law",
      words: {
        en: "What this law gives people who work in shops",
        es: "Lo que esta ley da a quienes trabajan en tiendas",
      },
    },
    {
      by: "lesson",
      from: [law("3(a)(ii)")],
      id: "protect-yourself",
      words: {
        en: "How to protect yourself from a violent customer or coworker",
        es: "Cómo protegerte de un cliente o compañero violento",
      },
    },
    {
      by: "lesson",
      from: [law("3(a)(iii)")],
      id: "calm-down",
      words: {
        en: "Calming a situation down before it turns violent",
        es: "Calmar una situación antes de que se vuelva violenta",
      },
    },
    {
      by: "lesson",
      from: [law("3(a)(iv)"), statePage("Overview")],
      id: "shooter",
      words: { en: "What to do when somebody is shooting", es: "Qué hacer cuando alguien dispara" },
    },
    {
      by: "lesson",
      from: [law("3(a)(v) and 3(c)")],
      id: "emergency",
      words: {
        en: "What to do in an emergency, and this shop’s exits and meeting places",
        es: "Qué hacer en una emergencia, y las salidas y puntos de encuentro de esta tienda",
      },
    },
    {
      by: "lesson",
      from: [law("3(a)(vi)")],
      id: "alarms",
      words: {
        en: "How to use the alarms and the panic buttons",
        es: "Cómo usar las alarmas y los botones de pánico",
      },
    },
    {
      by: "lesson",
      from: [law("3(b)"), statePage("Overview")],
      id: "managers",
      words: {
        en: "What managers do before, during and after, and where there was trouble before",
        es: "Lo que hace quien supervisa antes, durante y después, y dónde ya hubo problemas",
      },
    },
    {
      by: "company",
      from: [law("2(a) and 2(b)"), answers("How often do I need to distribute the policy?")],
      id: "policy",
      keptAs: "part",
      todo: { en: "Write your policy", es: "Escribir tu política" },
      words: {
        en: "Your written policy on violence in the shop, at hiring and every year",
        es: "Tu política por escrito sobre violencia en la tienda, al contratar y cada año",
      },
    },
    {
      by: "company",
      from: [law("4(a) and 4(c)"), statePage("Overview")],
      id: "written-notice",
      todo: {
        en: "Give what the training says in writing",
        es: "Dar por escrito lo que dice la capacitación",
      },
      words: {
        en: "What the training says, in writing: in English and in the person’s main language, when the state has a template in it",
        es: "Lo que dice la capacitación, por escrito: en inglés y en el idioma principal de la persona, cuando el estado tiene un modelo en ese idioma",
      },
    },
    {
      by: "company",
      from: [law("5(a), from January 1, 2027")],
      id: "silent-button",
      since: "2027-01-01",
      todo: {
        en: "Give each person a silent button",
        es: "Dar un botón silencioso a cada persona",
      },
      when: BIG_CHAIN,
      words: {
        en: "With 500 or more shop employees in the state, a silent button for each one to call for help",
        es: "Con 500 personas o más en tiendas del estado, un botón silencioso para que cada una pida ayuda",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [{ kind: "notRead" }],
  changes: [
    {
      from: [law("5(a), from January 1, 2027")],
      inLessons: false,
      means: {
        en: "With 500 or more shop employees in the state, each of them can call for help without a sound.",
        es: "Con 500 personas o más en tiendas del estado, cada una puede pedir ayuda sin hacer ruido.",
      },
      since: "2027-01-01",
      when: BIG_CHAIN,
      words: {
        en: "From January 1, 2027, everybody in a big chain gets a silent button",
        es: "Desde el 1 de enero de 2027, cada persona de una cadena grande tiene un botón silencioso",
      },
    },
  ],
  check: [],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [
        { for: { schedules: ["small"] }, from: [law("3(c)")], kind: "says", months: 24 },
        { from: [law("3(c)")], kind: "says", months: 12 },
      ],
      first: [
        { countedFrom: "firstDay", from: [law("3(c)")], kind: "says", limits: [{ days: 0 }] },
      ],
      from: [
        law("1(a), 1(b) and 1(d)"),
        answers("I have five retail employees at one store location and five at another"),
        answers("My cleaning business has employees who clean retail stores"),
      ],
      holds: [{ kind: "notRead" }],
      id: "shop-staff",
      lasts: [{ kind: "silent", read: [NY_LABOR_27_E.id] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Everybody who works in a shop", es: "Toda persona que trabaja en una tienda" },
    },
  ],
  id: "us-shop-violence-new-york",
  languages: ["es"],
  lessons: [
    {
      covers: ["the-law", "policy", "written-notice"],
      picture: "shield",
      title: { en: "Your safety comes before the sale", es: "Tu seguridad va antes que la venta" },
    },
    {
      covers: ["calm-down"],
      picture: "speech bubble",
      title: { en: "Calming down an angry customer", es: "Calmar a un cliente enojado" },
    },
    {
      covers: ["protect-yourself"],
      picture: "hand",
      title: { en: "When calm isn’t working", es: "Cuando la calma no funciona" },
    },
    {
      covers: ["emergency", "alarms", "silent-button"],
      picture: "open door",
      title: {
        en: "Exits, meeting places and alarms",
        es: "Salidas, puntos de encuentro y alarmas",
      },
    },
    {
      covers: ["shooter"],
      picture: "siren",
      title: { en: "If somebody is shooting", es: "Si alguien dispara" },
    },
    {
      covers: ["managers"],
      picture: "compass rose",
      title: { en: "If you run the shift", es: "Si estás a cargo del turno" },
    },
  ],
  name: { en: "Violence in shops, New\u00A0York", es: "Violencia en tiendas, Nueva\u00A0York" },
  needs: [
    {
      id: "workplaces",
      words: {
        en: "Each shop, with its emergency exits and meeting places",
        es: "Cada tienda, con sus salidas de emergencia y puntos de encuentro",
      },
    },
    {
      id: "equipment",
      words: {
        en: "The alarms and buttons in each shop, and how they work",
        es: "Las alarmas y los botones de cada tienda, y cómo funcionan",
      },
    },
    {
      id: "policy",
      words: {
        en: "Your policy on violence at work",
        es: "Tu política sobre violencia en el trabajo",
      },
    },
    {
      id: "contacts",
      words: { en: "Who to tell when something happens", es: "A quién avisar cuando pasa algo" },
    },
    { id: "risks", words: { en: "Where there was trouble before", es: "Dónde ya hubo problemas" } },
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [
        law("3(a)"),
        answers("Does this training need to be in-person to be considered interactive?"),
      ],
      kind: "says",
      words: {
        en: "Yes, as long as people answer and get a reply. The course has to show each shop’s own exits, meeting places and alarms.",
        es: "Sí, siempre que la gente responda y reciba una respuesta. El curso tiene que mostrar las salidas, los puntos de encuentro y las alarmas de cada tienda.",
      },
    },
  ],
  places: [NEW_YORK],
  proof: {
    keepFor: [{ kind: "silent", read: [NY_LABOR_27_E.id] }],
    keeps: [{ kind: "silent", read: [NY_LABOR_27_E.id] }],
  },
  schedules: [
    {
      from: [law("1(a), 1(b) and 1(d)"), law("3(c)")],
      id: "small",
      words: { en: "10 to 49 people in shops", es: "De 10 a 49 personas en tiendas" },
    },
    {
      from: [law("3(c)")],
      id: "large",
      words: { en: "50 or more people in shops", es: "50 personas o más en tiendas" },
    },
  ],
  subject: "shopViolence",
  texts: [NY_LABOR_27_E, NY_RETAIL_FAQ, NY_RETAIL_TRAINING],
  who: {
    from: [
      law("1(a), 1(b) and 1(d)"),
      answers("I have five retail employees at one store location and five at another"),
      answers("My cleaning business has employees who clean retail stores"),
    ],
    leavesOut: [
      {
        from: [{ article: "1(a), 1(b) and 1(d)", text: NY_LABOR_27_E.id }],
        quote:
          "“Retail store” means a store that sells consumer commodities at retail and which is not primarily engaged in the sale of food for consumption on the premises.",
        words: {
          en: "Places that mostly sell food to eat there",
          es: "Lugares que venden sobre todo comida para consumir ahí",
        },
      },
    ],
    line: [
      {
        words: {
          en: "From 10 people in shops, in the whole state",
          es: "Desde 10 personas en tiendas, en todo el estado",
        },
      },
    ],
    words: {
      en: "Companies with 10 or more shop employees in New York State, counting every shop, and companies whose people work on site in shops, such as cleaners.",
      es: "Empresas con 10 personas o más en tiendas del estado de Nueva York, sumando todas las tiendas, y las empresas cuya gente trabaja dentro de tiendas, como las de limpieza.",
    },
  },
  work: ["retail"],
};
