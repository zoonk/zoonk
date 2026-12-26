import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { PROTECTION_DIRECTIVE } from "./new-texts";
import { UNION_LANGUAGES } from "./words";

export const euProtectiveEquipment: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [{ article: "article 4(8)", text: PROTECTION_DIRECTIVE.id }],
      id: "wearing",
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
        de: "Die Ausrüstung richtig tragen, bei Bedarf mit Vorführung",
        en: "Wearing it the right way, with a demonstration when it helps",
        es: "Usarlo bien, con una demostración si hace falta",
        fr: "Bien la porter, avec une démonstration si besoin",
        it: "Indossarli bene, con una dimostrazione se serve",
        pl: "Prawidłowe noszenie, w razie potrzeby z pokazem",
        pt: "Usá-lo bem, com uma demonstração se for preciso",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "silent", read: [PROTECTION_DIRECTIVE.id] }],
      first: [{ kind: "notRead" }],
      from: [{ article: "article 4(8)", text: PROTECTION_DIRECTIVE.id }],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["protectiveEquipment"] }],
      starts: [{ kind: "notRead" }],
      who: {
        de: "Alle, die sie tragen",
        en: "Whoever wears it",
        es: "Quien lo usa",
        fr: "Quiconque en porte",
        it: "Chi li indossa",
        pl: "Osoby, które ich używają",
        pt: "Quem o usa",
      },
    },
  ],
  id: "eu-protective-equipment",
  languages: UNION_LANGUAGES,
  name: {
    de: "Schutzausrüstung",
    en: "Protective equipment",
    es: "Equipos de protección",
    fr: "Équipements de protection",
    it: "Dispositivi di protezione",
    pl: "Środki ochrony",
    pt: "Equipamento de proteção",
  },
  online: [{ kind: "notRead" }],
  places: [{ country: "EU" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "protectiveEquipment",
  texts: [PROTECTION_DIRECTIVE],
  who: {
    from: [{ article: "article 4(8)", text: PROTECTION_DIRECTIVE.id }],
    words: {
      de: "Jeder Betrieb, in dem die Arbeit Handschuhe, Brille, Helm, Maske oder andere Ausrüstung verlangt.",
      en: "Every company where the work calls for gloves, goggles, a helmet, a mask or other protection.",
      es: "Toda empresa donde el trabajo pide guantes, gafas, casco, mascarilla u otra protección.",
      fr: "Toute entreprise où le travail demande des gants, des lunettes, un casque, un masque ou une autre protection.",
      it: "Ogni azienda dove il lavoro richiede guanti, occhiali, casco, mascherina o altre protezioni.",
      pl: "Każda firma, w której praca wymaga rękawic, okularów, kasku, maski lub innej ochrony.",
      pt: "Todas as empresas onde o trabalho pede luvas, óculos, capacete, máscara ou outra proteção.",
    },
  },
});
