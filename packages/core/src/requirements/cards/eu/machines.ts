import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { EQUIPMENT_DIRECTIVE, GERMANY_EQUIPMENT } from "./new-texts";
import { UNION_LANGUAGES } from "./words";

export const euMachines: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [{ article: "article 9", text: EQUIPMENT_DIRECTIVE.id }],
      id: "use",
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
        de: "Sicher damit arbeiten, und was dabei schiefgehen kann",
        en: "Using them safely, and what can go wrong",
        es: "Usarlos sin riesgo, y qué puede salir mal",
        fr: "Les utiliser sans risque, et ce qui peut mal tourner",
        it: "Usarli senza rischi, e che cosa può andare storto",
        pl: "Bezpieczna praca i to, co może pójść źle",
        pt: "Usá-los em segurança, e o que pode correr mal",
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
          from: [{ article: "§ 12(1)", text: GERMANY_EQUIPMENT.id }],
          kind: "says",
          months: 12,
        },
        { kind: "notRead" },
      ],
      first: [
        {
          countedFrom: "newRole",
          for: { places: [{ country: "DE" }] },
          from: [{ article: "§ 12(1)", text: GERMANY_EQUIPMENT.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
        { kind: "notRead" },
      ],
      from: [{ article: "article 9", text: EQUIPMENT_DIRECTIVE.id }],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["machines", "forklifts", "couldFall"] }],
      starts: [{ kind: "notRead" }],
      who: {
        de: "Alle, die damit arbeiten",
        en: "Whoever uses them",
        es: "Quien los usa",
        fr: "Quiconque les utilise",
        it: "Chi li usa",
        pl: "Osoby, które ich używają",
        pt: "Quem os usa",
      },
    },
  ],
  id: "eu-machines",
  languages: UNION_LANGUAGES,
  name: {
    de: "Maschinen, Stapler und Leitern",
    en: "Machines, forklifts and ladders",
    es: "Máquinas, carretillas y escaleras",
    fr: "Machines, chariots et échelles",
    it: "Macchine, muletti e scale",
    pl: "Maszyny, wózki widłowe i drabiny",
    pt: "Máquinas, empilhadores e escadas",
  },
  online: [{ kind: "notRead" }],
  places: [{ country: "EU" }],
  proof: {
    keepFor: [{ kind: "silent", read: [EQUIPMENT_DIRECTIVE.id] }],
    keeps: [
      {
        fields: ["date", "personName"],
        for: { places: [{ country: "DE" }] },
        from: [{ article: "§ 12(1)", text: GERMANY_EQUIPMENT.id }],
        kind: "says",
        words: {
          de: "Die Richtlinie nennt kein Dokument. Deutschland verlangt das Datum jeder Unterweisung und die Namen.",
          en: "The directive names no document. Germany wants the day of each training and the names.",
          es: "La directiva no nombra un documento. Alemania pide la fecha de cada formación y los nombres.",
          fr: "La directive ne cite aucun document. L’Allemagne veut la date de chaque formation et les noms.",
          it: "La direttiva non indica un documento. La Germania vuole la data di ogni formazione e i nomi.",
          pl: "Dyrektywa nie wymienia dokumentu. Niemcy wymagają daty każdego szkolenia i nazwisk.",
          pt: "A diretiva não refere um documento. A Alemanha quer a data de cada formação e os nomes.",
        },
      },
      { kind: "notRead" },
    ],
  },
  subject: "machines",
  texts: [EQUIPMENT_DIRECTIVE, GERMANY_EQUIPMENT],
  who: {
    from: [{ article: "article 9", text: EQUIPMENT_DIRECTIVE.id }],
    words: {
      de: "Jeder Betrieb, in dem jemand mit Maschinen, Geräten, Staplern oder Leitern arbeitet. Viele Länder verlangen für Stapler einen eigenen Schein, und diese Regeln haben wir nicht gelesen.",
      en: "Every company where somebody works with machines, tools, forklifts or ladders. Many countries want a permit of its own for forklifts, and we haven’t read those rules.",
      es: "Toda empresa donde alguien trabaja con máquinas, herramientas, carretillas o escaleras. Muchos países piden un permiso propio para las carretillas, y no leímos esas reglas.",
      fr: "Toute entreprise où quelqu’un travaille avec des machines, des outils, des chariots ou des échelles. Beaucoup de pays demandent un permis à part pour les chariots, et nous n’avons pas lu ces règles.",
      it: "Ogni azienda dove qualcuno lavora con macchine, attrezzi, muletti o scale. Molti Paesi chiedono un patentino a parte per i muletti, e non abbiamo letto quelle regole.",
      pl: "Każda firma, w której ktoś pracuje z maszynami, narzędziami, wózkami lub drabinami. Wiele krajów wymaga osobnych uprawnień na wózki, a tych przepisów nie czytaliśmy.",
      pt: "Todas as empresas onde alguém trabalha com máquinas, ferramentas, empilhadores ou escadas. Muitos países pedem uma licença própria para empilhadores, e não lemos essas regras.",
    },
  },
});
