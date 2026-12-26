import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { MONEY_DIRECTIVE } from "./new-texts";
import { UNION_LANGUAGES } from "./words";

export const euMoneyLaundering: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "article 46(1)", text: MONEY_DIRECTIVE.id }],
      id: "course",
      words: {
        de: "Ein verdächtiges Geschäft bemerken, und was dann zu tun ist",
        en: "Noticing a suspicious deal, and what to do then",
        es: "Notar una operación sospechosa, y qué hacer entonces",
        fr: "Repérer une opération suspecte, et que faire alors",
        it: "Notare un’operazione sospetta, e che cosa fare",
        pl: "Rozpoznanie podejrzanej transakcji i co wtedy zrobić",
        pt: "Notar uma operação suspeita, e o que fazer então",
      },
    },
  ],
  id: "eu-money-laundering",
  languages: UNION_LANGUAGES,
  name: {
    de: "Geldwäsche erkennen",
    en: "Money laundering",
    es: "Blanqueo de dinero",
    fr: "Blanchiment d’argent",
    it: "Riciclaggio di denaro",
    pl: "Pranie pieniędzy",
    pt: "Branqueamento de capitais",
  },

  places: [{ country: "EU" }],

  subject: "moneyLaundering",
  texts: [MONEY_DIRECTIVE],
  when: {
    words: {
      de: "Laufend, ohne festen Abstand.",
      en: "Ongoing, with no fixed interval.",
      es: "De forma continua, sin un plazo fijo.",
      fr: "En continu, sans rythme fixe.",
      it: "In modo continuo, senza un intervallo fisso.",
      pl: "Na bieżąco, bez stałego odstępu.",
      pt: "De forma contínua, sem um intervalo fixo.",
    },
  },
  who: {
    conditions: [{ work: ["accountsOrHomes"] }],
    from: [{ article: "articles 2(1) and 46(1)", text: MONEY_DIRECTIVE.id }],
    people: {
      de: "Alle, die mit Kundengeschäften zu tun haben",
      en: "Whoever deals with clients’ business",
      es: "Quien trabaja con los asuntos de los clientes",
      fr: "Quiconque s’occupe des affaires des clients",
      it: "Chi segue gli affari dei clienti",
      pl: "Osoby obsługujące sprawy klientów",
      pt: "Quem trata dos assuntos dos clientes",
    },
    words: {
      de: "Buchhaltung, Steuerberatung, Immobilienbüros, Notariate und andere, die das Gesetz nennt. Jedes Land hat sein eigenes Gesetz dazu.",
      en: "Accountants, tax advisers, estate agents, notaries and others the law names. Each country has its own law on it.",
      es: "Contables, asesores fiscales, inmobiliarias, notarías y otros que nombra la ley. Cada país tiene su propia ley.",
      fr: "Comptables, conseillers fiscaux, agences immobilières, notaires et d’autres que la loi nomme. Chaque pays a sa propre loi.",
      it: "Commercialisti, consulenti fiscali, agenzie immobiliari, notai e altri indicati dalla legge. Ogni Paese ha la sua legge.",
      pl: "Księgowi, doradcy podatkowi, pośrednicy nieruchomości, notariusze i inni wymienieni w prawie. Każdy kraj ma własną ustawę.",
      pt: "Contabilistas, consultores fiscais, imobiliárias, notários e outros que a lei refere. Cada país tem a sua própria lei.",
    },
  },
});
