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
        de: "Mündlich, zur eigenen Arbeit, anhand eurer Betriebsanweisung. Dazu gehört, was die Stoffe mit der Gesundheit machen und wann es eine ärztliche Vorsorge gibt",
        en: "Said aloud, about each person’s own job, from the company’s written instructions. It includes what the chemicals do to people’s health, and when they can have a medical check-up",
        es: "De viva voz, sobre el trabajo de cada persona, con las instrucciones escritas de la empresa. Incluye qué hacen los productos a la salud y cuándo hay derecho a un reconocimiento médico",
        fr: "À voix haute, sur le travail de chacun, à partir des instructions écrites de l’entreprise. Avec ce que les produits font à la santé, et quand on a droit à un examen médical",
        it: "A voce, sul lavoro di ciascuno, partendo dalle istruzioni scritte dell’azienda. Comprende che cosa fanno le sostanze alla salute e quando si ha diritto a una visita medica",
        pl: "Ustnie, o pracy każdej osoby, na podstawie pisemnych instrukcji firmy. Także o wpływie chemikaliów na zdrowie i o tym, kiedy przysługują badania lekarskie",
        pt: "De viva voz, sobre o trabalho de cada pessoa, a partir das instruções escritas da empresa. Inclui o que os produtos fazem à saúde e quando há direito a um exame médico",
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
        de: "Ein Blatt für jede Arbeit mit gefährlichen Stoffen schreiben",
        en: "Write a notice for each job with dangerous chemicals",
        es: "Escribir una ficha para cada puesto con productos peligrosos",
        fr: "Rédiger une notice pour chaque poste exposé",
        it: "Scrivere una scheda per ogni lavoro con sostanze pericolose",
        pl: "Napisać kartę dla każdej pracy z niebezpiecznymi chemikaliami",
        pt: "Escrever uma ficha para cada posto com produtos perigosos",
      },
      words: {
        de: "Ein Blatt für jede Arbeit mit gefährlichen Stoffen, aktuell gehalten (notice de poste)",
        en: "A notice for each job with dangerous chemicals, kept up to date (notice de poste)",
        es: "Una ficha para cada puesto con productos peligrosos, al día (notice de poste)",
        fr: "Une notice pour chaque poste exposé à des produits dangereux, tenue à jour (notice de poste)",
        it: "Una scheda per ogni lavoro con sostanze pericolose, aggiornata (notice de poste)",
        pl: "Karta dla każdej pracy z niebezpiecznymi chemikaliami, na bieżąco aktualizowana (notice de poste)",
        pt: "Uma ficha para cada posto com produtos perigosos, atualizada (notice de poste)",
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
        en: "An administrative fine of up to €50,000.",
        es: "Una multa administrativa de hasta 50.000 €.",
        fr: "Jusqu’à 50 000 € d’amende administrative.",
        it: "Una sanzione amministrativa fino a 50.000 €.",
        pl: "Kara administracyjna do 50 000 €.",
        pt: "Uma multa administrativa até 50 000 €.",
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
      from: [
        cite(CHEMICALS_DIRECTIVE, "article 8(1)"),
        cite(PORTUGAL_CHEMICALS, "artigo 16.º, n.º 1"),
      ],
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
        de: "Wer mit gefährlichen Stoffen oder in ihrer Nähe arbeitet",
        en: "Whoever works with dangerous chemicals, or close to them",
        es: "Quien trabaja con productos químicos peligrosos, o cerca de ellos",
        fr: "Qui travaille avec des produits chimiques dangereux, ou à proximité",
        it: "Chi lavora con sostanze pericolose, o vicino a esse",
        pl: "Osoby pracujące z niebezpiecznymi chemikaliami albo w ich pobliżu",
        pt: "Quem trabalha com produtos químicos perigosos, ou perto deles",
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
    alsoIn: [
      {
        places: [{ country: "DE" }],
        words: {
          de: "In Deutschland braucht es Betriebsanweisung und unterschriebene Unterweisung nicht, wo eure Bewertung nur eine geringe Gefahr ergibt.",
          en: "Germany asks for no written instructions or signed talk where your own look at the risks finds only a slight danger.",
          es: "Alemania no pide instrucciones escritas ni charla firmada donde tu evaluación solo encuentra un peligro leve.",
          fr: "L’Allemagne n’exige ni instructions écrites ni instruction signée si votre évaluation ne trouve qu’un faible danger.",
          it: "La Germania non chiede istruzioni scritte né un colloquio firmato dove la vostra valutazione trova solo un pericolo lieve.",
          pl: "Niemcy nie wymagają pisemnych instrukcji ani podpisanego instruktażu, gdy ocena ryzyka wykaże tylko niewielkie zagrożenie.",
          pt: "A Alemanha não pede instruções escritas nem conversa assinada onde a vossa avaliação só encontra um perigo ligeiro.",
        },
      },
    ],
    from: [
      cite(CHEMICALS_DIRECTIVE, "article 8(1)"),
      cite(SPAIN_CHEMICALS, "art. 2.1"),
      cite(GERMANY_CHEMICALS, "§ 6 Abs. 13"),
    ],
    words: {
      de: "Jede Firma, in der jemand mit gefährlichen Stoffen arbeitet. Starke Reiniger, Farben, Kleber, Haarprodukte und Dämpfe aus der Arbeit können dazugehören.",
      en: "Every company where somebody works with dangerous chemicals. Strong cleaners, paint, glue, hair products and fumes from the work can be among them.",
      es: "Toda empresa donde alguien trabaja con productos químicos peligrosos. Pueden serlo limpiadores fuertes, pintura, pegamento, productos para el pelo y los humos del trabajo.",
      fr: "Toute entreprise où quelqu’un travaille avec des produits chimiques dangereux. Les nettoyants forts, peintures, colles, produits capillaires et fumées du travail peuvent en être.",
      it: "Ogni azienda dove qualcuno lavora con sostanze pericolose. Possono esserlo detergenti forti, vernici, colle, prodotti per capelli e i fumi del lavoro.",
      pl: "Każda firma, w której ktoś pracuje z niebezpiecznymi chemikaliami. Mogą nimi być silne środki czystości, farby, kleje, produkty do włosów i opary z pracy.",
      pt: "Todas as empresas onde alguém trabalha com produtos químicos perigosos. Podem sê-lo produtos de limpeza fortes, tintas, colas, produtos para o cabelo e os fumos do trabalho.",
    },
  },
  work: ["chemicals"],
});
