/* oxlint-disable max-lines -- One law is one file, in every language it’s read in. */
import { type LawWithoutCourse } from "../../requirement-contract";
import { GERMANY_CHEMICALS, GERMANY_CHEMICALS_FINES } from "../de/safety-texts";
import { SPAIN_CHEMICALS, SPAIN_FINES, SPAIN_SAFETY } from "../es/safety-texts";
import { FRANCE_CHEMICALS, FRANCE_CHEMICALS_NOTICE } from "../fr/danger-texts";
import { FRANCE_FINES, FRANCE_SAFETY_WHEN } from "../fr/safety-texts";
import { describeLaw } from "../law-without-course";
import { PORTUGAL_CHEMICALS } from "../pt/safety-texts";
import { NOT_READ, silent } from "../unsaid";
import { ITALY_CHEMICALS, ITALY_SAFETY } from "./italy-texts";
import { FRANCE, GERMANY, POLAND, PORTUGAL, SPAIN } from "./places";
import { POLAND_LABOR_CODE, POLAND_SAFETY } from "./poland-texts";
import {
  AS_EVERY_JOB,
  SAFETY_COST,
  SPAIN_WHEN_NEEDED,
  cite,
  portugalSerious,
} from "./safety-claims";
import { CHEMICALS_DIRECTIVE } from "./safety-texts";
import { UNION_LANGUAGES, WHO_KNOWS_THE_WORK } from "./words";

export const euChemicals: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        cite(CHEMICALS_DIRECTIVE, "article 8(1)"),
        cite(SPAIN_CHEMICALS, "art. 9.1"),
        cite(FRANCE_CHEMICALS, "R4412-38"),
        cite(ITALY_CHEMICALS, "art. 227, comma 1"),
        cite(PORTUGAL_CHEMICALS, "artigo 16.º, n.º 2"),
        cite(PORTUGAL_CHEMICALS, "artigo 16.º, n.º 4"),
      ],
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
      for: GERMANY,
      from: [cite(GERMANY_CHEMICALS, "§ 14 Abs. 2")],
      id: "germany-aloud",
      who: WHO_KNOWS_THE_WORK,
      words: {
        de: "Mündlich, am eigenen Arbeitsplatz, anhand der Betriebsanweisung. Dazu gehört auch, was die Stoffe mit der Gesundheit machen",
        en: "Said aloud, about each person’s own job, from the company’s written instructions. It includes what the chemicals do to people’s health",
        es: "De viva voz, sobre el puesto de cada persona, con las instrucciones escritas de la empresa. También qué hacen los productos a la salud",
        fr: "De vive voix, sur le poste de chacun, à partir des consignes écrites de l’entreprise. Y compris les effets des produits sur la santé",
        it: "A voce, sul posto di ognuno, con le istruzioni scritte dell’azienda. Anche gli effetti dei prodotti sulla salute",
        pl: "Ustnie, o stanowisku danej osoby, na podstawie pisemnej instrukcji firmy. Także o tym, jak substancje wpływają na zdrowie",
        pt: "De viva voz, sobre o posto de cada pessoa, com as instruções escritas da empresa. Inclui o que os produtos fazem à saúde",
      },
    },
    {
      by: "company",
      from: [
        cite(CHEMICALS_DIRECTIVE, "article 8(1)"),
        cite(SPAIN_CHEMICALS, "art. 9.2.d"),
        cite(FRANCE_CHEMICALS, "R4412-38"),
      ],
      id: "data-sheets",
      todo: {
        de: "Die Sicherheitsdatenblätter zugänglich machen",
        en: "Put the safety data sheets within reach",
        es: "Tener a mano las fichas de seguridad",
        fr: "Mettre les fiches de sécurité à portée",
        it: "Tenere a portata le schede di sicurezza",
        pl: "Udostępnić karty charakterystyki",
        pt: "Ter as fichas de segurança à mão",
      },
      words: {
        de: "Zugang zu den Sicherheitsdatenblättern, die der Lieferant mitgibt",
        en: "The safety data sheets the supplier gives you, where people can read them",
        es: "Las fichas de datos de seguridad del proveedor, al alcance de todos",
        fr: "L’accès aux fiches de données de sécurité du fournisseur",
        it: "L’accesso alle schede di sicurezza date dal fornitore",
        pl: "Dostęp do kart charakterystyki od dostawcy",
        pt: "O acesso às fichas de dados de segurança do fornecedor",
      },
    },
    {
      by: "company",
      for: FRANCE,
      from: [cite(FRANCE_CHEMICALS_NOTICE, "R4412-39")],
      id: "france-notice",
      todo: {
        de: "Für jeden Arbeitsplatz ein Merkblatt schreiben",
        en: "Write a notice for each job",
        es: "Escribir una ficha para cada puesto",
        fr: "Rédiger une notice par poste",
        it: "Scrivere una scheda per ogni posto",
        pl: "Napisać kartę dla każdego stanowiska",
        pt: "Escrever uma ficha para cada posto",
      },
      words: {
        de: "Ein Merkblatt für jeden Arbeitsplatz mit gefährlichen Stoffen (notice de poste)",
        en: "A notice for each job with dangerous chemicals (notice de poste)",
        es: "Una ficha para cada puesto con productos peligrosos (notice de poste)",
        fr: "Une notice de poste pour chaque poste exposé à des produits dangereux",
        it: "Una scheda per ogni posto con prodotti pericolosi (notice de poste)",
        pl: "Karta dla każdego stanowiska z niebezpiecznymi substancjami (notice de poste)",
        pt: "Uma ficha para cada posto com produtos perigosos (notice de poste)",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      for: GERMANY,
      from: [cite(GERMANY_CHEMICALS, "§ 14 Abs. 1"), cite(GERMANY_CHEMICALS, "§ 14 Abs. 2")],
      kind: "says",
      words: {
        de: "Eure schriftliche Betriebsanweisung, in einer Sprache, die alle verstehen",
        en: "Your written instructions on the chemicals, in a language everybody understands",
        es: "Tus instrucciones por escrito, en un idioma que entienda todo el mundo",
        fr: "Vos consignes écrites, dans une langue que chacun comprend",
        it: "Le vostre istruzioni scritte, in una lingua che tutti capiscono",
        pl: "Wasza pisemna instrukcja, w języku zrozumiałym dla wszystkich",
        pt: "As vossas instruções por escrito, numa língua que todos entendam",
      },
    },
    NOT_READ,
  ],
  cost: [
    {
      for: GERMANY,
      from: [cite(GERMANY_CHEMICALS_FINES, "§ 26 Abs. 3")],
      kind: "says",
      words: {
        de: "Bis zu 50.000 € Bußgeld.",
        en: "A fine of up to €50,000.",
        es: "Multa de hasta 50.000 €.",
        fr: "Jusqu’à 50 000 € d’amende.",
        it: "Multa fino a 50.000 €.",
        pl: "Grzywna do 50 000 €.",
        pt: "Multa até 50 000 €.",
      },
    },
    portugalSerious(cite(PORTUGAL_CHEMICALS, "artigo 16.º, n.º 5")),
    ...SAFETY_COST,
  ],
  groups: [
    {
      again: [
        { for: GERMANY, from: [cite(GERMANY_CHEMICALS, "§ 14 Abs. 2")], kind: "says", months: 12 },
        SPAIN_WHEN_NEEDED,
        { ...silent(PORTUGAL_CHEMICALS), for: PORTUGAL },
        NOT_READ,
      ],
      first: [
        {
          countedFrom: "newRole",
          for: GERMANY,
          from: [cite(GERMANY_CHEMICALS, "§ 14 Abs. 2")],
          kind: "says",
          limits: [{ days: 0 }],
        },
        ...AS_EVERY_JOB,
        { ...silent(PORTUGAL_CHEMICALS), for: PORTUGAL },
        NOT_READ,
      ],
      from: [cite(CHEMICALS_DIRECTIVE, "article 8(1)")],
      holds: [
        { ...silent(GERMANY_CHEMICALS), for: GERMANY },
        { ...silent(SPAIN_CHEMICALS), for: SPAIN },
        NOT_READ,
      ],
      id: "exposed",
      lasts: [
        { ...silent(GERMANY_CHEMICALS), for: GERMANY },
        { ...silent(SPAIN_CHEMICALS), for: SPAIN },
        { ...silent(PORTUGAL_CHEMICALS), for: PORTUGAL },
        NOT_READ,
      ],
      reaches: [{ does: ["chemicals"] }],
      starts: [
        {
          for: POLAND,
          from: [cite(POLAND_SAFETY, "§ 11 ust. 3")],
          kind: "says",
          words: {
            de: "Ein neuer gefährlicher Stoff kommt an den Arbeitsplatz",
            en: "A new dangerous chemical comes into the job",
            es: "Llega al puesto un producto peligroso nuevo",
            fr: "Un nouveau produit dangereux arrive au poste",
            it: "Un nuovo prodotto pericoloso arriva al posto di lavoro",
            pl: "Na stanowisku pojawia się nowa niebezpieczna substancja",
            pt: "Chega ao posto um novo produto perigoso",
          },
        },
        {
          from: [
            cite(CHEMICALS_DIRECTIVE, "article 8(1)"),
            cite(SPAIN_CHEMICALS, "art. 9.3"),
            cite(ITALY_SAFETY, "art. 37, comma 4"),
            cite(ITALY_CHEMICALS, "art. 227, comma 2"),
            cite(PORTUGAL_CHEMICALS, "artigo 16.º, n.º 3"),
          ],
          kind: "says",
          words: {
            de: "Etwas ändert sich, etwa ein neuer Stoff",
            en: "Something changes, such as a new chemical",
            es: "Cambia algo, por ejemplo un producto nuevo",
            fr: "Quelque chose change, un nouveau produit par exemple",
            it: "Cambia qualcosa, per esempio un prodotto nuovo",
            pl: "Coś się zmienia, na przykład pojawia się nowa substancja",
            pt: "Algo muda, por exemplo um produto novo",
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
  online: [
    {
      for: GERMANY,
      from: [cite(GERMANY_CHEMICALS, "§ 14 Abs. 2")],
      kind: "says",
      words: {
        de: "Nicht allein. Die Unterweisung ist mündlich.",
        en: "Not by itself. The talk is said aloud.",
        es: "No por sí solo. La instrucción se da de viva voz.",
        fr: "Pas à lui seul. L’instruction se fait de vive voix.",
        it: "Non da solo. L’istruzione si dà a voce.",
        pl: "Nie samo. Instruktaż odbywa się ustnie.",
        pt: "Não por si só. A instrução é dada de viva voz.",
      },
    },
    {
      from: [
        cite(CHEMICALS_DIRECTIVE, "article 8(1)"),
        cite(SPAIN_CHEMICALS, "art. 9.3"),
        cite(ITALY_CHEMICALS, "art. 227, comma 2"),
        cite(PORTUGAL_CHEMICALS, "artigo 16.º, n.º 3"),
      ],
      kind: "says",
      words: {
        de: "Es kommt auf die Gefahr an. Je größer sie ist, desto eher muss es jemand persönlich erklären.",
        en: "It depends on the danger. The greater it is, the more it calls for somebody explaining it in person.",
        es: "Depende del peligro. Cuanto mayor sea, más hace falta que alguien lo explique en persona.",
        fr: "Cela dépend du danger. Plus il est grand, plus il faut l’expliquer en personne.",
        it: "Dipende dal pericolo. Più è grande, più serve qualcuno che lo spieghi di persona.",
        pl: "Zależy od zagrożenia. Im większe, tym bardziej trzeba wyjaśnić je osobiście.",
        pt: "Depende do perigo. Quanto maior for, mais é preciso alguém explicar em pessoa.",
      },
    },
  ],
  places: [{ country: "EU" }],
  proof: {
    keepFor: [
      { ...silent(GERMANY_CHEMICALS), for: GERMANY },
      { ...silent(SPAIN_CHEMICALS), for: SPAIN },
      NOT_READ,
    ],
    keeps: [
      {
        fields: ["content", "date", "personSignature"],
        for: GERMANY,
        from: [cite(GERMANY_CHEMICALS, "§ 14 Abs. 2")],
        kind: "says",
        words: {
          de: "Inhalt und Zeitpunkt, schriftlich, von allen unterschrieben, die dabei waren.",
          en: "What was taught and when, in writing, signed by everybody who was there.",
          es: "Qué se enseñó y cuándo, por escrito y firmado por quienes estuvieron.",
          fr: "Le contenu et la date, par écrit, signés par toutes les personnes présentes.",
          it: "Che cosa è stato insegnato e quando, per iscritto, firmato da chi c’era.",
          pl: "Czego uczono i kiedy, na piśmie, z podpisami wszystkich obecnych.",
          pt: "O que foi ensinado e quando, por escrito, assinado por quem lá esteve.",
        },
      },
      { ...silent(SPAIN_CHEMICALS), for: SPAIN },
      NOT_READ,
    ],
  },
  subject: "chemicals",
  texts: [
    GERMANY_CHEMICALS,
    SPAIN_CHEMICALS,
    FRANCE_CHEMICALS,
    FRANCE_CHEMICALS_NOTICE,
    ITALY_CHEMICALS,
    PORTUGAL_CHEMICALS,
    POLAND_SAFETY,
    CHEMICALS_DIRECTIVE,
    SPAIN_SAFETY,
    FRANCE_SAFETY_WHEN,
    ITALY_SAFETY,
    GERMANY_CHEMICALS_FINES,
    SPAIN_FINES,
    FRANCE_FINES,
    POLAND_LABOR_CODE,
  ],
  who: {
    from: [cite(CHEMICALS_DIRECTIVE, "article 8(1)")],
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
