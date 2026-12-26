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
        de: "In Deutschland: die Erstbelehrung, vor dem ersten Arbeitstag",
        en: "In Germany, a first talk about illness and food, before the first day",
        es: "En Alemania, una primera charla sobre enfermedades y alimentos, antes del primer día",
        fr: "En Allemagne, un premier entretien sur les maladies et les aliments, avant le premier jour",
        it: "In Germania, un primo colloquio su malattie e alimenti, prima del primo giorno",
        pl: "W Niemczech: pierwsza rozmowa o chorobach i żywności, przed pierwszym dniem pracy",
        pt: "Na Alemanha, uma primeira conversa sobre doenças e alimentos, antes do primeiro dia",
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
        de: "In Frankreich: ein Kurs von 14 Stunden für mindestens eine Person im Restaurant",
        en: "In France, a 14-hour course for at least one person in the restaurant",
        es: "En Francia, un curso de 14 horas para al menos una persona del restaurante",
        fr: "En France, une formation de 14 heures pour au moins une personne du restaurant",
        it: "In Francia, un corso di 14 ore per almeno una persona del ristorante",
        pl: "We Francji: 14-godzinny kurs dla co najmniej jednej osoby w restauracji",
        pt: "Em França, um curso de 14 horas para pelo menos uma pessoa do restaurante",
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
  places: [{ country: "EU" }],
  proof: {
    words: {
      de: "Die EU-Verordnung nennt kein Dokument. In Deutschland liegen die Bescheinigung und die letzte Belehrung im Betrieb. Haltet fest, wann die Schulung war, was dran war und wer dabei war.",
      en: "The European law names no document. Germany wants the first certificate and the last talk on file at work. Keep the date, what was taught and who took it.",
      es: "La ley europea no nombra un documento. Alemania pide tener en el trabajo el primer certificado y la última charla. Guarda la fecha, lo que se enseñó y quién participó.",
      fr: "La loi européenne ne cite aucun document. L’Allemagne veut le premier certificat et le dernier entretien sur place. Gardez la date, le contenu et le nom des participants.",
      it: "La legge europea non indica un documento. La Germania vuole sul posto il primo certificato e l’ultimo colloquio. Conservate la data, gli argomenti e chi ha partecipato.",
      pl: "Prawo UE nie wymienia dokumentu. Niemcy wymagają przechowywania w firmie pierwszego zaświadczenia i ostatniego pouczenia. Warto zapisać datę, temat i listę osób.",
      pt: "A lei europeia não refere um documento. A Alemanha quer no local o primeiro certificado e a última conversa. Guarde a data, o que foi ensinado e quem participou.",
    },
  },
  subject: "food",
  texts: [FOOD_REGULATION, GERMANY_FOOD_ILLNESS, GERMANY_FOOD_HYGIENE, FRANCE_FOOD],
  time: {
    words: {
      de: "Die EU-Verordnung legt keine Stundenzahl fest. Frankreich schon: 14 Stunden für eine Person je Restaurant.",
      en: "The European law sets no hours. France does: 14 for one person in each restaurant.",
      es: "La ley europea no fija horas. Francia sí: 14 para una persona de cada restaurante.",
      fr: "La loi européenne ne fixe pas de durée. La France, si : 14 heures pour une personne par restaurant.",
      it: "La legge europea non fissa un numero di ore. La Francia sì: 14 per una persona di ogni ristorante.",
      pl: "Prawo UE nie określa liczby godzin. Francja tak: 14 dla jednej osoby w każdej restauracji.",
      pt: "A lei europeia não define horas. A França define: 14 para uma pessoa de cada restaurante.",
    },
  },
  when: {
    again: [{ for: inGermany, from: [germany("§ 43(4)")], months: 24 }],
    first: [{ countedFrom: "newRole", days: 0, for: inGermany, from: [germany("§ 43(1)")] }],
    words: {
      de: "Die EU-Verordnung nennt keinen Abstand. In Deutschland vor dem ersten Arbeitstag und dann alle 2 Jahre.",
      en: "The European law gives no interval. In Germany, before the first day and then every 2 years.",
      es: "La ley europea no dice cada cuánto. En Alemania, antes del primer día y luego cada 2 años.",
      fr: "La loi européenne ne fixe pas de rythme. En Allemagne, avant le premier jour, puis tous les 2 ans.",
      it: "La legge europea non dice ogni quanto. In Germania, prima del primo giorno e poi ogni 2 anni.",
      pl: "Prawo UE nie podaje częstotliwości. W Niemczech przed pierwszym dniem, a potem co 2 lata.",
      pt: "A lei europeia não diz de quanto em quanto tempo. Na Alemanha, antes do primeiro dia e depois a cada 2 anos.",
    },
  },
  who: {
    conditions: [{ work: ["foodService", "restaurantOrBar"] }],
    from: [source("annex II, chapter XII")],
    people: {
      de: "Alle, die mit Lebensmitteln arbeiten",
      en: "Whoever handles food",
      es: "Quien manipula alimentos",
      fr: "Quiconque manipule des aliments",
      it: "Chi manipola alimenti",
      pl: "Osoby pracujące z żywnością",
      pt: "Quem manipula alimentos",
    },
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
