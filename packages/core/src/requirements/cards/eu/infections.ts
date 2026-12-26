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
        de: "Mündlich, zur eigenen Arbeit, anhand der Betriebsanweisung, mit allgemeiner Beratung zur Gesundheit und dazu, wann es eine ärztliche Vorsorge gibt",
        en: "Said aloud, about each person’s own job, from the written instructions, with general advice on health and on when they can have a medical check-up",
        es: "De viva voz, sobre el trabajo de cada persona, con las instrucciones escritas, y con consejos generales de salud y sobre cuándo hay derecho a un reconocimiento médico",
        fr: "À voix haute, sur le travail de chacun, à partir des instructions écrites, avec des conseils généraux de santé et sur le droit à un examen médical",
        it: "A voce, sul lavoro di ciascuno, partendo dalle istruzioni scritte, con consigli generali sulla salute e su quando si ha diritto a una visita medica",
        pl: "Ustnie, o pracy każdej osoby, na podstawie pisemnych instrukcji, z ogólną poradą o zdrowiu i o tym, kiedy przysługują badania lekarskie",
        pt: "De viva voz, sobre o trabalho de cada pessoa, a partir das instruções escritas, com conselhos gerais de saúde e sobre quando há direito a um exame médico",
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
      alsoIn: [
        {
          places: [{ country: "IT" }],
          words: {
            de: "In Italien außerdem gut sichtbare Schilder",
            en: "In Italy, also signs that are easy to see",
            es: "En Italia, además, carteles bien visibles",
            fr: "En Italie, aussi des panneaux bien visibles",
            it: "In Italia, anche cartelli ben visibili",
            pl: "We Włoszech również dobrze widoczne tablice",
            pt: "Em Itália, também avisos bem visíveis",
          },
        },
      ],
      by: "company",
      from: [
        cite(INFECTIONS_DIRECTIVE, "article 10(1)"),
        cite(SPAIN_INFECTIONS, "art. 12.3"),
        cite(ITALY_INFECTIONS, "art. 278, comma 4"),
        cite(GERMANY_INFECTIONS, "§ 14 Abs. 1"),
      ],
      id: "instructions",
      todo: {
        de: "Aufschreiben, was nach einem Unfall zu tun ist",
        en: "Write down what to do after an accident",
        es: "Escribir qué hacer tras un accidente",
        fr: "Écrire que faire après un accident",
        it: "Scrivere che cosa fare dopo un incidente",
        pl: "Spisać, co robić po wypadku",
        pt: "Escrever o que fazer depois de um acidente",
      },
      words: {
        de: "Schriftliche Anweisungen am Arbeitsplatz, auch für schwere Unfälle",
        en: "Written instructions where people work, a serious accident included",
        es: "Instrucciones escritas en el lugar de trabajo, también para un accidente grave",
        fr: "Des instructions écrites sur le lieu de travail, accident grave compris",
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
        en: "An administrative fine of up to €5,000.",
        es: "Una multa administrativa de hasta 5.000 €.",
        fr: "Jusqu’à 5 000 € d’amende administrative.",
        it: "Una sanzione amministrativa fino a 5.000 €.",
        pl: "Kara administracyjna do 5000 €.",
        pt: "Uma multa administrativa até 5000 €.",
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
      starts: [
        {
          for: FRANCE,
          from: [cite(FRANCE_INFECTIONS, "R4425-7")],
          kind: "says",
          words: {
            de: "Die Arbeitsweise ändert sich deutlich",
            en: "The way the work is done changes a lot",
            es: "La forma de trabajar cambia mucho",
            fr: "Les procédés de travail changent nettement",
            it: "Il modo di lavorare cambia molto",
            pl: "Sposób pracy wyraźnie się zmienia",
            pt: "A forma de trabalhar muda muito",
          },
        },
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
    alsoIn: [
      {
        places: [{ country: "FR" }],
        words: {
          de: "In Frankreich ist diese Schulung nicht verlangt, wenn niemand gezielt mit Erregern arbeitet und eure Bewertung keine besondere Gefahr findet.",
          en: "In France, this training isn’t asked for when nobody works with germs on purpose and your look at the risks finds no special danger.",
          es: "En Francia no se pide esta formación si nadie trabaja con gérmenes a propósito y tu evaluación no encuentra un peligro especial.",
          fr: "En France, cette formation n’est pas exigée si personne n’utilise de germes volontairement et si votre évaluation ne trouve pas de risque spécifique.",
          it: "In Francia questa formazione non è richiesta se nessuno lavora con germi di proposito e la vostra valutazione non trova un pericolo particolare.",
          pl: "We Francji to szkolenie nie jest wymagane, gdy nikt nie pracuje z zarazkami celowo, a ocena ryzyka nie wykazuje szczególnego zagrożenia.",
          pt: "Em França, esta formação não é pedida quando ninguém trabalha com germes de propósito e a vossa avaliação não encontra um perigo especial.",
        },
      },
    ],
    from: [cite(INFECTIONS_DIRECTIVE, "article 3(1)"), cite(FRANCE_INFECTIONS_SCOPE, "R4421-1")],
    words: {
      de: "Praxen, Pflegeheime, Labore und andere Orte, wo man mit Krankheitserregern in Kontakt kommen kann, etwa durch Tiere, Abfall oder Abwasser.",
      en: "Clinics, care homes, labs and other places where people can come into contact with germs that make them ill, such as from animals, waste or sewage.",
      es: "Clínicas, residencias, laboratorios y otros lugares donde se puede entrar en contacto con gérmenes que enferman, por ejemplo de animales, residuos o aguas residuales.",
      fr: "Les cliniques, maisons de retraite, laboratoires et autres lieux où l’on peut être en contact avec des germes qui rendent malade, par exemple par des animaux, des déchets ou des eaux usées.",
      it: "Cliniche, case di cura, laboratori e altri luoghi dove si può entrare in contatto con germi che fanno ammalare, per esempio da animali, rifiuti o acque di scarico.",
      pl: "Przychodnie, domy opieki, laboratoria i inne miejsca, gdzie można mieć kontakt z zarazkami, które wywołują choroby, np. od zwierząt, z odpadów lub ścieków.",
      pt: "Clínicas, lares, laboratórios e outros locais onde se pode ter contacto com germes que causam doenças, por exemplo de animais, resíduos ou esgotos.",
    },
  },
  work: ["bloodOrGerms", "healthCare"],
});
