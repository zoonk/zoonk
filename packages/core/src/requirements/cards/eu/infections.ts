import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { GERMANY_INFECTIONS, INFECTIONS_DIRECTIVE } from "./new-texts";
import { UNION_LANGUAGES } from "./words";

export const euInfections: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "article 9(1)", text: INFECTIONS_DIRECTIVE.id }],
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

  places: [{ country: "EU" }],
  proof: {
    shows: [
      {
        fields: ["content", "date", "personSignature"],
        for: { places: [{ country: "DE" }] },
        from: [{ article: "§ 14(3)", text: GERMANY_INFECTIONS.id }],
      },
    ],
    words: {
      de: "Die Richtlinie nennt kein Dokument. Deutschland verlangt Inhalt und Datum, von allen unterschrieben.",
      en: "The directive names no document. Germany wants what was taught and the day, signed by each person.",
      es: "La directiva no nombra un documento. Alemania pide lo que se enseñó y la fecha, con la firma de cada persona.",
      fr: "La directive ne cite aucun document. L’Allemagne veut le contenu et la date, signés par chacun.",
      it: "La direttiva non indica un documento. La Germania vuole gli argomenti e la data, con la firma di ognuno.",
      pl: "Dyrektywa nie wymienia dokumentu. Niemcy wymagają tematu i daty z podpisem każdej osoby.",
      pt: "A diretiva não refere um documento. A Alemanha quer o conteúdo e a data, com a assinatura de cada pessoa.",
    },
  },
  subject: "bloodAndNeedles",
  texts: [INFECTIONS_DIRECTIVE, GERMANY_INFECTIONS],
  when: {
    again: [
      {
        for: { places: [{ country: "DE" }] },
        from: [{ article: "§ 14(3)", text: GERMANY_INFECTIONS.id }],
        months: 12,
      },
    ],
    first: [
      {
        countedFrom: "newRole",
        days: 0,
        from: [
          { article: "article 9(2)", text: INFECTIONS_DIRECTIVE.id },
          { article: "§ 14(3)", text: GERMANY_INFECTIONS.id },
        ],
      },
    ],
    words: {
      de: "Vor dem ersten Kontakt, und wieder, wenn sich die Gefahr ändert. In Deutschland mindestens jedes Jahr.",
      en: "Before the first contact, and again when the danger changes. In Germany, at least every year.",
      es: "Antes del primer contacto, y otra vez cuando cambia el peligro. En Alemania, al menos cada año.",
      fr: "Avant le premier contact, et de nouveau quand le danger change. En Allemagne, au moins chaque année.",
      it: "Prima del primo contatto, e di nuovo quando il pericolo cambia. In Germania, almeno ogni anno.",
      pl: "Przed pierwszym kontaktem i ponownie, gdy zmienia się zagrożenie. W Niemczech co najmniej raz w roku.",
      pt: "Antes do primeiro contacto, e de novo quando o perigo muda. Na Alemanha, pelo menos todos os anos.",
    },
  },
  who: {
    conditions: [{ work: ["healthCare"] }],
    from: [{ article: "article 9(1)", text: INFECTIONS_DIRECTIVE.id }],
    people: {
      de: "Alle, die sich bei der Arbeit anstecken können",
      en: "Whoever could catch something at work",
      es: "Quien puede contagiarse en el trabajo",
      fr: "Quiconque risque une infection au travail",
      it: "Chi può contagiarsi sul lavoro",
      pl: "Osoby narażone na zakażenie w pracy",
      pt: "Quem pode ser infetado no trabalho",
    },
    words: {
      de: "Praxen, Kliniken, Pflege, Labore und andere Betriebe, in denen Menschen mit Keimen in Kontakt kommen.",
      en: "Clinics, care homes, labs and other places where people can come into contact with germs.",
      es: "Clínicas, residencias, laboratorios y otros lugares donde la gente puede estar en contacto con gérmenes.",
      fr: "Cabinets, cliniques, maisons de retraite, laboratoires et autres lieux où l’on peut être en contact avec des microbes.",
      it: "Studi medici, cliniche, case di cura, laboratori e altri luoghi dove si può entrare in contatto con germi.",
      pl: "Przychodnie, domy opieki, laboratoria i inne miejsca, w których można mieć kontakt z zarazkami.",
      pt: "Clínicas, lares, laboratórios e outros locais onde as pessoas podem ter contacto com germes.",
    },
  },
});
