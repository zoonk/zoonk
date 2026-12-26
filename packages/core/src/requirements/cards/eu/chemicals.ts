import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { CHEMICALS_DIRECTIVE, GERMANY_CHEMICALS } from "./new-texts";
import { UNION_LANGUAGES } from "./words";

export const euChemicals: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "article 8(1)", text: CHEMICALS_DIRECTIVE.id }],
      id: "dangers",
      words: {
        de: "Welche Stoffe gefährlich sind, was sie anrichten und wie man sich schützt",
        en: "Which chemicals are dangerous, what they do and how to stay safe",
        es: "Qué productos son peligrosos, qué hacen y cómo protegerse",
        fr: "Quels produits sont dangereux, ce qu’ils font et comment s’en protéger",
        it: "Quali prodotti sono pericolosi, che cosa fanno e come proteggersi",
        pl: "Które substancje są niebezpieczne, co robią i jak się chronić",
        pt: "Que produtos são perigosos, o que fazem e como se proteger",
      },
    },
    {
      by: "person",
      for: { places: [{ country: "DE" }] },
      from: [{ article: "§ 14(2)", text: GERMANY_CHEMICALS.id }],
      id: "germany-aloud",
      who: {
        de: "Jemand, der die Arbeit kennt",
        en: "Somebody who knows the work",
        es: "Alguien que conoce el trabajo",
        fr: "Une personne qui connaît le travail",
        it: "Chi conosce il lavoro",
        pl: "Osoba, która zna tę pracę",
        pt: "Alguém que conhece o trabalho",
      },
      words: {
        de: "In Deutschland: mündlich, anhand der Betriebsanweisung",
        en: "In Germany, said aloud, from the company’s own instructions",
        es: "En Alemania, de viva voz, con las instrucciones de la empresa",
        fr: "En Allemagne, de vive voix, à partir des consignes de l’entreprise",
        it: "In Germania, a voce, con le istruzioni dell’azienda",
        pl: "W Niemczech: ustnie, na podstawie instrukcji firmy",
        pt: "Na Alemanha, de viva voz, com as instruções da empresa",
      },
    },
  ],
  id: "eu-chemicals",
  languages: UNION_LANGUAGES,
  name: {
    de: "Gefahrstoffe",
    en: "Chemicals at work",
    es: "Productos químicos en el trabajo",
    fr: "Produits chimiques au travail",
    it: "Prodotti chimici sul lavoro",
    pl: "Substancje chemiczne w pracy",
    pt: "Produtos químicos no trabalho",
  },

  places: [{ country: "EU" }],

  subject: "chemicals",
  texts: [CHEMICALS_DIRECTIVE, GERMANY_CHEMICALS],
  when: {
    words: {
      de: "Die Richtlinie nennt keinen Abstand. Neue Stoffe brauchen neue Hinweise.",
      en: "The directive gives no interval. A new chemical needs new training.",
      es: "La directiva no dice cada cuánto. Un producto nuevo pide una formación nueva.",
      fr: "La directive ne fixe pas de rythme. Un nouveau produit demande une nouvelle formation.",
      it: "La direttiva non dice ogni quanto. Un prodotto nuovo richiede una nuova formazione.",
      pl: "Dyrektywa nie podaje częstotliwości. Nowa substancja wymaga nowego szkolenia.",
      pt: "A diretiva não diz de quanto em quanto tempo. Um produto novo pede uma nova formação.",
    },
  },
  who: {
    conditions: [{ work: ["chemicals", "cleaning"] }],
    from: [{ article: "article 8(1)", text: CHEMICALS_DIRECTIVE.id }],
    people: {
      de: "Alle, die mit Gefahrstoffen arbeiten",
      en: "Whoever works with chemicals",
      es: "Quien trabaja con productos químicos",
      fr: "Quiconque travaille avec des produits chimiques",
      it: "Chi lavora con prodotti chimici",
      pl: "Osoby pracujące z substancjami chemicznymi",
      pt: "Quem trabalha com produtos químicos",
    },
    words: {
      de: "Jeder Betrieb, in dem jemand mit gefährlichen Stoffen arbeitet. Starke Reiniger, Farbe, Kleber und Haarprodukte können dazugehören: Das Etikett sagt es.",
      en: "Every company where somebody works with dangerous chemicals. Strong cleaners, paint, glue and hair products can be among them: the label says so.",
      es: "Toda empresa donde alguien trabaja con productos peligrosos. Limpiadores fuertes, pintura, pegamento y productos para el pelo pueden serlo: lo dice la etiqueta.",
      fr: "Toute entreprise où quelqu’un travaille avec des produits dangereux. Nettoyants puissants, peinture, colle et produits pour cheveux peuvent en faire partie : l’étiquette le dit.",
      it: "Ogni azienda dove qualcuno lavora con prodotti pericolosi. Detergenti forti, vernici, colle e prodotti per capelli possono esserlo: lo dice l’etichetta.",
      pl: "Każda firma, w której ktoś pracuje z niebezpiecznymi substancjami. Mogą to być silne środki czystości, farby, kleje i kosmetyki do włosów: mówi o tym etykieta.",
      pt: "Todas as empresas onde alguém trabalha com produtos perigosos. Detergentes fortes, tinta, cola e produtos para o cabelo podem ser: o rótulo diz.",
    },
  },
});
