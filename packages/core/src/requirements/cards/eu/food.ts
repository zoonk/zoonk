import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import {
  FOOD_REGULATION,
  FRANCE_FOOD,
  GERMANY_FOOD_HYGIENE,
  GERMANY_FOOD_ILLNESS,
} from "./new-texts";
import { UNION_LANGUAGES } from "./words";

const source = (article: string) => ({ article, text: FOOD_REGULATION.id });
const germany = (article: string) => ({ article, text: GERMANY_FOOD_ILLNESS.id });
const france = { article: "Formation obligatoire en hygiène alimentaire", text: FRANCE_FOOD.id };
const inGermany = { places: [{ country: "DE" }] };
const inFrance = { places: [{ country: "FR" }] };

export const euFood: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        source("annex II, chapter XII, point 1"),
        { article: "§ 4(1)", text: GERMANY_FOOD_HYGIENE.id },
      ],
      id: "hygiene",
      words: {
        de: "Lebensmittelhygiene, passend zur Aufgabe: saubere Hände, Kühlung, Rohes und Gekochtes trennen, Allergene",
        en: "Food hygiene for each person’s job: clean hands, the right temperatures, raw apart from cooked, allergies",
        es: "Higiene de los alimentos según el puesto: manos limpias, temperaturas, crudo separado de cocinado, alergias",
        fr: "L’hygiène alimentaire selon le poste : mains propres, températures, cru et cuit séparés, allergies",
        it: "Igiene degli alimenti secondo la mansione: mani pulite, temperature, crudo separato dal cotto, allergie",
        pl: "Higiena żywności na danym stanowisku: czyste ręce, temperatury, surowe osobno od gotowanego, alergie",
        pt: "Higiene dos alimentos para cada função: mãos limpas, temperaturas, cru separado do cozinhado, alergias",
      },
    },
    {
      by: "lesson",
      from: [source("annex II, chapter XII, point 2")],
      id: "plan",
      words: {
        de: "Der Hygieneplan (HACCP), für alle, die ihn führen",
        en: "The hygiene plan (HACCP), for whoever runs it",
        es: "El plan de higiene (APPCC), para quien lo lleva",
        fr: "Le plan d’hygiène (HACCP), pour qui s’en occupe",
        it: "Il piano di igiene (HACCP), per chi lo gestisce",
        pl: "Plan higieny (HACCP), dla osób, które go prowadzą",
        pt: "O plano de higiene (HACCP), para quem o gere",
      },
    },
    {
      by: "person",
      for: inGermany,
      from: [germany("§ 43(1)")],
      id: "germany-first",
      who: {
        de: "Das Gesundheitsamt oder eine beauftragte Praxis",
        en: "The health office, or a doctor it chose",
        es: "La oficina de salud, o un médico que ella eligió",
        fr: "Le service de santé, ou un médecin qu’il a choisi",
        it: "L’ufficio sanitario, o un medico incaricato",
        pl: "Urząd zdrowia lub wyznaczony lekarz",
        pt: "A autoridade de saúde, ou um médico que ela indicou",
      },
      words: {
        de: "Die Erstbelehrung, vor dem ersten Arbeitstag",
        en: "A first talk about illness and food, before the first day",
        es: "Una primera charla sobre enfermedades y alimentos, antes del primer día",
        fr: "Un premier entretien sur les maladies et les aliments, avant le premier jour",
        it: "Un primo colloquio su malattie e alimenti, prima del primo giorno",
        pl: "Pierwsza rozmowa o chorobach i żywności, przed pierwszym dniem pracy",
        pt: "Uma primeira conversa sobre doenças e alimentos, antes do primeiro dia",
      },
    },
    {
      by: "person",
      for: inFrance,
      from: [france],
      id: "france",
      minutes: 840,
      who: {
        de: "Eine zugelassene Schule, zum Teil vor Ort",
        en: "An authorized school, partly in person",
        es: "Una escuela autorizada, en parte presencial",
        fr: "Un organisme autorisé, en partie en présentiel",
        it: "Una scuola autorizzata, in parte in presenza",
        pl: "Uprawniona szkoła, częściowo na miejscu",
        pt: "Uma escola autorizada, em parte presencial",
      },
      words: {
        de: "Ein Kurs von 14 Stunden für mindestens eine Person im Restaurant",
        en: "A 14-hour course for at least one person in the restaurant",
        es: "Un curso de 14 horas para al menos una persona del restaurante",
        fr: "Une formation de 14 heures pour au moins une personne du restaurant",
        it: "Un corso di 14 ore per almeno una persona del ristorante",
        pl: "14-godzinny kurs dla co najmniej jednej osoby w restauracji",
        pt: "Um curso de 14 horas para pelo menos uma pessoa do restaurante",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [
        { for: inGermany, from: [germany("§ 43(4)")], kind: "says", months: 24 },
        { kind: "silent", read: [FOOD_REGULATION.id] },
      ],
      first: [
        {
          countedFrom: "newRole",
          for: inGermany,
          from: [germany("§ 43(1)")],
          kind: "says",
          limits: [{ days: 0 }],
        },
        { kind: "notRead" },
      ],
      from: [source("annex II, chapter XII")],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "silent", read: [FOOD_REGULATION.id] }],
      reaches: [{ does: ["food", "restaurantOrBar"] }],
      starts: [{ kind: "notRead" }],
      who: {
        de: "Alle, die mit Lebensmitteln arbeiten",
        en: "Whoever handles food",
        es: "Quien manipula alimentos",
        fr: "Quiconque manipule des aliments",
        it: "Chi manipola alimenti",
        pl: "Osoby pracujące z żywnością",
        pt: "Quem manipula alimentos",
      },
    },
  ],
  id: "eu-food",
  languages: UNION_LANGUAGES,
  name: {
    de: "Lebensmittelhygiene",
    en: "Food hygiene",
    es: "Higiene de los alimentos",
    fr: "Hygiène alimentaire",
    it: "Igiene degli alimenti",
    pl: "Higiena żywności",
    pt: "Higiene alimentar",
  },
  online: [{ kind: "notRead" }],
  places: [{ country: "EU" }],
  proof: {
    keepFor: [{ kind: "silent", read: [FOOD_REGULATION.id] }],
    keeps: [{ kind: "silent", read: [FOOD_REGULATION.id] }],
  },
  subject: "food",
  texts: [FOOD_REGULATION, GERMANY_FOOD_ILLNESS, GERMANY_FOOD_HYGIENE, FRANCE_FOOD],
  who: {
    from: [source("annex II, chapter XII")],
    words: {
      de: "Jeder Betrieb, der Lebensmittel zubereitet, serviert oder verkauft, egal wie groß. Länder und Regionen können mehr verlangen: In Italien legt jede Region ihren Kurs fest, und diese Regeln haben wir nicht gelesen.",
      en: "Every company that makes, serves or sells food, of any size. A country or a region can ask for more: in Italy each region sets its own course, and we haven’t read those rules.",
      es: "Toda empresa que prepara, sirve o vende alimentos, de cualquier tamaño. Un país o una región puede pedir más: en Italia cada región define su curso, y no leímos esas reglas.",
      fr: "Toute entreprise qui prépare, sert ou vend des aliments, quelle que soit sa taille. Un pays ou une région peut demander plus : en Italie, chaque région fixe sa formation, et nous n’avons pas lu ces règles.",
      it: "Ogni azienda che prepara, serve o vende alimenti, di qualsiasi dimensione. Un Paese o una regione può chiedere di più: in Italia ogni regione stabilisce il proprio corso, e non abbiamo letto quelle regole.",
      pl: "Każda firma, która przygotowuje, podaje lub sprzedaje żywność, niezależnie od wielkości. Kraj lub region może wymagać więcej: we Włoszech każdy region ustala własny kurs, a tych przepisów nie czytaliśmy.",
      pt: "Todas as empresas que preparam, servem ou vendem alimentos, de qualquer tamanho. Um país ou uma região pode pedir mais: em Itália cada região define o seu curso, e não lemos essas regras.",
    },
  },
});
