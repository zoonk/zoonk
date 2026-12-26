/* oxlint-disable max-lines -- One law is one file, in every language it’s read in. */
import { type LawWithoutCourse } from "../../requirement-contract";
import { GERMANY_INFECTIONS, GERMANY_SAFETY } from "../de/safety-texts";
import { SPAIN_FINES, SPAIN_INFECTIONS } from "../es/safety-texts";
import {
  FRANCE_INFECTIONS,
  FRANCE_INFECTIONS_CONTENT,
  FRANCE_INFECTIONS_SCOPE,
} from "../fr/danger-texts";
import { FRANCE_FINES } from "../fr/safety-texts";
import { describeLaw } from "../law-without-course";
import { PORTUGAL_INFECTIONS } from "../pt/safety-texts";
import { NOT_READ, silent } from "../unsaid";
import { ITALY_INFECTIONS } from "./italy-texts";
import { FRANCE, GERMANY, ITALY, POLAND, PORTUGAL, SPAIN } from "./places";
import { POLAND_INFECTIONS, POLAND_LABOR_CODE } from "./poland-texts";
import { SAFETY_COST, cite } from "./safety-claims";
import { INFECTIONS_DIRECTIVE } from "./safety-texts";
import { NEW_DANGERS, REGULARLY, UNION_LANGUAGES, WHEN_NEEDED, WHO_KNOWS_THE_WORK } from "./words";

export const euInfections: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        cite(INFECTIONS_DIRECTIVE, "article 9(1)"),
        cite(SPAIN_INFECTIONS, "art. 12.1"),
        cite(FRANCE_INFECTIONS_CONTENT, "R4425-6"),
        cite(PORTUGAL_INFECTIONS, "artigo 17.º, n.º 2"),
        cite(POLAND_INFECTIONS, "§ 7 pkt 12"),
      ],
      id: "course",
      words: {
        de: "Wie man sich ansteckt, wie man es vermeidet, Hygiene, Schutzkleidung und was nach einem Unfall zu tun ist",
        en: "How infections spread, how to avoid them, hygiene, protective clothes and what to do after an accident",
        es: "Cómo se contagian, cómo evitarlo, higiene, ropa de protección y qué hacer después de un accidente",
        fr: "Comment on se contamine, comment l’éviter, l’hygiène, les vêtements de protection et que faire après un accident",
        it: "Come ci si contagia, come evitarlo, igiene, indumenti protettivi e che cosa fare dopo un incidente",
        pl: "Jak dochodzi do zakażenia, jak go uniknąć, higiena, odzież ochronna i co robić po wypadku",
        pt: "Como se contrai, como evitar, higiene, roupa de proteção e o que fazer depois de um acidente",
      },
    },
    {
      by: "person",
      for: GERMANY,
      from: [cite(GERMANY_INFECTIONS, "§ 14 Abs. 2")],
      id: "germany-aloud",
      who: WHO_KNOWS_THE_WORK,
      words: {
        de: "Mündlich, am eigenen Arbeitsplatz, anhand der Betriebsanweisung, mit einer allgemeinen arbeitsmedizinischen Beratung",
        en: "Said aloud, about each person’s own job, from the written instructions, with general advice on health at work",
        es: "De viva voz, sobre el puesto de cada persona, con las instrucciones escritas y consejos generales de salud laboral",
        fr: "De vive voix, sur le poste de chacun, à partir des consignes écrites, avec un conseil général de santé au travail",
        it: "A voce, sul posto di ognuno, con le istruzioni scritte e una consulenza generale di medicina del lavoro",
        pl: "Ustnie, o stanowisku danej osoby, na podstawie pisemnej instrukcji, z ogólną poradą z medycyny pracy",
        pt: "De viva voz, sobre o posto de cada pessoa, com as instruções escritas e um conselho geral de saúde no trabalho",
      },
    },
    {
      by: "lesson",
      for: FRANCE,
      from: [cite(FRANCE_INFECTIONS_CONTENT, "R4425-6")],
      id: "france-waste",
      words: {
        de: "Abfälle trennen, lagern und entsorgen",
        en: "Sorting, storing and getting rid of the waste",
        es: "Separar, guardar y eliminar los residuos",
        fr: "Trier, stocker et éliminer les déchets",
        it: "Separare, conservare e smaltire i rifiuti",
        pl: "Segregowanie, przechowywanie i usuwanie odpadów",
        pt: "Separar, guardar e eliminar os resíduos",
      },
    },
    {
      by: "company",
      from: [
        cite(INFECTIONS_DIRECTIVE, "article 10(1)"),
        cite(SPAIN_INFECTIONS, "art. 12.3"),
        cite(ITALY_INFECTIONS, "art. 278, comma 4"),
        cite(GERMANY_INFECTIONS, "§ 14 Abs. 1"),
      ],
      id: "instructions",
      todo: {
        de: "Aushängen, was nach einem Unfall zu tun ist",
        en: "Put up what to do after an accident",
        es: "Colgar qué hacer tras un accidente",
        fr: "Afficher quoi faire après un accident",
        it: "Affiggere che cosa fare dopo un incidente",
        pl: "Wywiesić, co robić po wypadku",
        pt: "Afixar o que fazer após um acidente",
      },
      words: {
        de: "Schriftliche Anweisungen am Arbeitsplatz, auch für einen schweren Unfall",
        en: "Written instructions where people work, a serious accident included",
        es: "Instrucciones escritas en el lugar de trabajo, también para un accidente grave",
        fr: "Des consignes écrites sur le lieu de travail, y compris pour un accident grave",
        it: "Istruzioni scritte sul posto di lavoro, anche per un incidente grave",
        pl: "Pisemne instrukcje w miejscu pracy, także na wypadek poważnego zdarzenia",
        pt: "Instruções escritas no local de trabalho, também para um acidente grave",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      for: GERMANY,
      from: [cite(GERMANY_INFECTIONS, "§ 14 Abs. 1")],
      kind: "says",
      words: {
        de: "Eure schriftliche Betriebsanweisung, bevor die Arbeit beginnt",
        en: "Your written instructions, before the work starts",
        es: "Tus instrucciones por escrito, antes de empezar el trabajo",
        fr: "Vos consignes écrites, avant de commencer le travail",
        it: "Le vostre istruzioni scritte, prima di iniziare il lavoro",
        pl: "Wasza pisemna instrukcja, przed rozpoczęciem pracy",
        pt: "As vossas instruções por escrito, antes de começar o trabalho",
      },
    },
    NOT_READ,
  ],
  cost: [
    {
      for: GERMANY,
      from: [cite(GERMANY_SAFETY, "§ 25 Abs. 2")],
      kind: "says",
      words: {
        de: "Bis zu 5.000 € Bußgeld.",
        en: "A fine of up to €5,000.",
        es: "Multa de hasta 5.000 €.",
        fr: "Jusqu’à 5 000 € d’amende.",
        it: "Multa fino a 5.000 €.",
        pl: "Grzywna do 5000 €.",
        pt: "Multa até 5000 €.",
      },
    },
    ...SAFETY_COST,
  ],
  groups: [
    {
      again: [
        { for: GERMANY, from: [cite(GERMANY_INFECTIONS, "§ 14 Abs. 3")], kind: "says", months: 12 },
        {
          for: ITALY,
          from: [cite(ITALY_INFECTIONS, "art. 278, comma 3")],
          kind: "says",
          months: 60,
        },
        {
          for: SPAIN,
          from: [cite(SPAIN_INFECTIONS, "art. 12.2")],
          kind: "says",
          months: "inWords",
          words: WHEN_NEEDED,
        },
        {
          for: FRANCE,
          from: [cite(FRANCE_INFECTIONS, "R4425-7")],
          kind: "says",
          months: "inWords",
          words: REGULARLY,
        },
        {
          for: PORTUGAL,
          from: [cite(PORTUGAL_INFECTIONS, "artigo 17.º, n.º 2")],
          kind: "says",
          months: "inWords",
          words: REGULARLY,
        },
        {
          for: POLAND,
          from: [cite(POLAND_INFECTIONS, "§ 7 pkt 12"), cite(POLAND_INFECTIONS, "§ 9 ust. 2")],
          kind: "says",
          months: "inWords",
          words: {
            de: "Im Rhythmus der Arbeitsschutzschulung.",
            en: "On the dates of the training on safety in each job.",
            es: "Con las fechas de la formación sobre seguridad en cada puesto.",
            fr: "Aux dates de la formation à la sécurité de chaque poste.",
            it: "Con le date della formazione sulla sicurezza per ogni mansione.",
            pl: "W terminach szkoleń BHP.",
            pt: "Nas datas da formação de segurança de cada posto.",
          },
        },
        {
          from: [cite(INFECTIONS_DIRECTIVE, "article 9(2)")],
          kind: "says",
          months: "inWords",
          words: WHEN_NEEDED,
        },
      ],
      first: [
        {
          countedFrom: "newRole",
          from: [
            cite(INFECTIONS_DIRECTIVE, "article 9(2)"),
            cite(SPAIN_INFECTIONS, "art. 12.2"),
            cite(GERMANY_INFECTIONS, "§ 14 Abs. 3"),
            cite(FRANCE_INFECTIONS, "R4425-7"),
            cite(ITALY_INFECTIONS, "art. 278, comma 3"),
            cite(PORTUGAL_INFECTIONS, "artigo 17.º, n.º 1"),
          ],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [
        cite(INFECTIONS_DIRECTIVE, "article 3(1)"),
        cite(INFECTIONS_DIRECTIVE, "article 9(1)"),
      ],
      holds: [NOT_READ],
      id: "them",
      lasts: [
        { ...silent(SPAIN_INFECTIONS), for: SPAIN },
        { ...silent(GERMANY_INFECTIONS), for: GERMANY },
        NOT_READ,
      ],
      reaches: [{ does: ["animalsOrWaste", "healthCare", "touchesBlood"] }],
      starts: [
        {
          from: [cite(INFECTIONS_DIRECTIVE, "article 9(2)"), cite(SPAIN_INFECTIONS, "art. 12.2")],
          kind: "says",
          words: NEW_DANGERS,
        },
      ],
      who: {
        de: "Alle, die sich bei der Arbeit anstecken können",
        en: "Whoever could catch something at work",
        es: "Quien puede contagiarse en el trabajo",
        fr: "Quiconque risque une infection au travail",
        it: "Chi può contagiarsi sul lavoro",
        pl: "Osoby narażone na zakażenie w pracy",
        pt: "Quem pode ser infetado no trabalho",
      },
    },
  ],
  id: "eu-infections",
  languages: UNION_LANGUAGES,
  name: {
    de: "Infektionen und Nadelstiche",
    en: "Infections and needles",
    es: "Infecciones y agujas",
    fr: "Infections et aiguilles",
    it: "Infezioni e aghi",
    pl: "Zakażenia i igły",
    pt: "Infeções e agulhas",
  },
  online: [
    {
      for: GERMANY,
      from: [cite(GERMANY_INFECTIONS, "§ 14 Abs. 2")],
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
    { ...silent(SPAIN_INFECTIONS), for: SPAIN },
    NOT_READ,
  ],
  places: [{ country: "EU" }],
  proof: {
    keepFor: [
      { ...silent(GERMANY_INFECTIONS), for: GERMANY },
      { ...silent(SPAIN_INFECTIONS), for: SPAIN },
      NOT_READ,
    ],
    keeps: [
      {
        fields: ["content", "date", "personSignature"],
        for: GERMANY,
        from: [cite(GERMANY_INFECTIONS, "§ 14 Abs. 3")],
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
      { ...silent(SPAIN_INFECTIONS), for: SPAIN },
      NOT_READ,
    ],
  },
  subject: "bloodAndNeedles",
  texts: [
    GERMANY_INFECTIONS,
    SPAIN_INFECTIONS,
    FRANCE_INFECTIONS,
    FRANCE_INFECTIONS_CONTENT,
    FRANCE_INFECTIONS_SCOPE,
    ITALY_INFECTIONS,
    PORTUGAL_INFECTIONS,
    POLAND_INFECTIONS,
    INFECTIONS_DIRECTIVE,
    GERMANY_SAFETY,
    SPAIN_FINES,
    FRANCE_FINES,
    POLAND_LABOR_CODE,
  ],
  who: {
    from: [cite(INFECTIONS_DIRECTIVE, "article 3(1)"), cite(FRANCE_INFECTIONS_SCOPE, "R4421-1")],
    words: {
      de: "Praxen, Kliniken, Pflege, Labore und andere Betriebe, in denen Menschen mit Keimen in Kontakt kommen, etwa mit Tieren, Abfall oder Abwasser. In Frankreich gilt es nicht, wenn die Risikobeurteilung keine besondere Gefahr zeigt.",
      en: "Clinics, care homes, labs and other places where people can come into contact with germs, such as from animals, waste or sewage. In France it doesn’t count where your look at the risks finds no special danger.",
      es: "Clínicas, residencias, laboratorios y otros lugares donde la gente puede estar en contacto con gérmenes, como los de animales, residuos o aguas sucias. En Francia no se aplica si la evaluación de riesgos no muestra un peligro concreto.",
      fr: "Cabinets, cliniques, maisons de retraite, laboratoires et autres lieux où l’on peut être en contact avec des microbes, ceux des animaux, des déchets ou des eaux usées par exemple. En France, elle ne s’applique pas si l’évaluation des risques ne montre pas de risque spécifique.",
      it: "Studi medici, cliniche, case di cura, laboratori e altri luoghi dove si può entrare in contatto con germi, per esempio da animali, rifiuti o acque sporche. In Francia non vale se la valutazione dei rischi non mostra un pericolo specifico.",
      pl: "Przychodnie, domy opieki, laboratoria i inne miejsca, w których można mieć kontakt z zarazkami, na przykład od zwierząt, z odpadów lub ścieków. We Francji nie dotyczy to firm, w których ocena ryzyka nie wykazuje szczególnego zagrożenia.",
      pt: "Clínicas, lares, laboratórios e outros locais onde as pessoas podem ter contacto com germes, como os de animais, lixo ou esgotos. Em França não se aplica se a avaliação de riscos não mostrar um perigo específico.",
    },
  },
});
