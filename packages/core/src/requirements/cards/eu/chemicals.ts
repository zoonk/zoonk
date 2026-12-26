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
        de: "Mündlich, anhand der Betriebsanweisung",
        en: "Said aloud, from the company’s own instructions",
        es: "De viva voz, con las instrucciones de la empresa",
        fr: "De vive voix, à partir des consignes de l’entreprise",
        it: "A voce, con le istruzioni dell’azienda",
        pl: "Ustnie, na podstawie instrukcji firmy",
        pt: "De viva voz, com as instruções da empresa",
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
          for: { places: [{ country: "DE" }] },
          from: [{ article: "§ 14(2)", text: GERMANY_CHEMICALS.id }],
          kind: "says",
          months: 12,
        },
        { kind: "notRead" },
      ],
      first: [
        {
          countedFrom: "newRole",
          for: { places: [{ country: "DE" }] },
          from: [{ article: "§ 14(2)", text: GERMANY_CHEMICALS.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
        { kind: "notRead" },
      ],
      from: [{ article: "article 8(1)", text: CHEMICALS_DIRECTIVE.id }],
      holds: [{ kind: "notRead" }],
      id: "exposed",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["chemicals", "cleansBuildings"] }],
      starts: [
        {
          from: [{ article: "article 8(1)", text: CHEMICALS_DIRECTIVE.id }],
          kind: "says",
          words: {
            de: "Ein neuer Stoff kommt dazu",
            en: "A new chemical arrives",
            es: "Llega un producto nuevo",
            fr: "Un nouveau produit arrive",
            it: "Arriva un prodotto nuovo",
            pl: "Pojawia się nowa substancja",
            pt: "Chega um produto novo",
          },
        },
      ],
      who: {
        de: "Alle, die mit Gefahrstoffen arbeiten",
        en: "Whoever works with chemicals",
        es: "Quien trabaja con productos químicos",
        fr: "Quiconque travaille avec des produits chimiques",
        it: "Chi lavora con prodotti chimici",
        pl: "Osoby pracujące z substancjami chemicznymi",
        pt: "Quem trabalha com produtos químicos",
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
  online: [{ kind: "notRead" }],
  places: [{ country: "EU" }],
  proof: {
    keepFor: [{ kind: "notRead" }],
    keeps: [
      {
        fields: ["content", "date", "personSignature"],
        for: { places: [{ country: "DE" }] },
        from: [{ article: "§ 14(2)", text: GERMANY_CHEMICALS.id }],
        kind: "says",
        words: {
          de: "Was dran war und wann, schriftlich und von allen unterschrieben, die dabei waren.",
          en: "What was taught and when, in writing, signed by everybody who was there.",
          es: "Lo que se enseñó y cuándo, por escrito y con la firma de cada participante.",
          fr: "Ce qui a été enseigné et quand, par écrit, avec la signature de chaque participant.",
          it: "Che cosa è stato insegnato e quando, per iscritto, con la firma di chi ha partecipato.",
          pl: "Temat i data na piśmie, z podpisem każdej przeszkolonej osoby.",
          pt: "O que foi ensinado e quando, por escrito e com a assinatura de quem participou.",
        },
      },
      { kind: "notRead" },
    ],
  },
  subject: "chemicals",
  texts: [CHEMICALS_DIRECTIVE, GERMANY_CHEMICALS],
  who: {
    from: [{ article: "article 8(1)", text: CHEMICALS_DIRECTIVE.id }],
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
