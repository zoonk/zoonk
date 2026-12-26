import { type LawWithoutCourse } from "../../requirement-contract";
import { GERMANY_PREVENTION } from "../de/texts";
import { SPAIN_SAFETY } from "../es/texts";
import { describeLaw } from "../law-without-course";
import {
  FRANCE_FIRE_DRILLS,
  FRANCE_FIRST_AID,
  ITALY_FIRST_AID,
  POLAND_LABOR_CODE,
  PORTUGAL_SAFETY,
} from "./new-texts";
import { ITALY_SAFETY, SAFETY_DIRECTIVE } from "./texts";
import { UNION_LANGUAGES } from "./words";

const source = (article: string) => ({ article, text: SAFETY_DIRECTIVE.id });
const germany = (article: string) => ({ article, text: GERMANY_PREVENTION.id });
const italy = (article: string) => ({ article, text: ITALY_FIRST_AID.id });
const inGermany = { places: [{ country: "DE" }] };
const inItaly = { places: [{ country: "IT" }] };
const inFrance = { places: [{ country: "FR" }] };

export const euFirstAid: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [
        source("article 8(2)"),
        { article: "artículo 20", text: SPAIN_SAFETY.id },
        { article: "articolo 37, comma 9", text: ITALY_SAFETY.id },
        { article: "artigo 20.º, n.º 3", text: PORTUGAL_SAFETY.id },
        { article: "art. 209¹", text: POLAND_LABOR_CODE.id },
        germany("§ 26(2)"),
        { article: "R4224-15", text: FRANCE_FIRST_AID.id },
      ],
      id: "course",
      who: {
        de: "Eine Erste-Hilfe- oder Brandschutzschule",
        en: "A first aid or fire safety school",
        es: "Una escuela de primeros auxilios o de incendios",
        fr: "Un organisme de secourisme ou de sécurité incendie",
        it: "Una scuola di primo soccorso o antincendio",
        pl: "Szkoła pierwszej pomocy lub ochrony przeciwpożarowej",
        pt: "Uma escola de primeiros socorros ou de incêndios",
      },
      words: {
        de: "Erste Hilfe, Feuer löschen und alle sicher hinausbringen",
        en: "First aid, putting out a small fire and getting everybody out",
        es: "Primeros auxilios, apagar un fuego pequeño y sacar a todo el mundo",
        fr: "Les premiers secours, éteindre un petit feu et faire sortir tout le monde",
        it: "Primo soccorso, spegnere un piccolo incendio e far uscire tutti",
        pl: "Pierwsza pomoc, gaszenie małego pożaru i wyprowadzenie wszystkich",
        pt: "Primeiros socorros, apagar um fogo pequeno e tirar toda a gente",
      },
    },
    {
      by: "company",
      from: [source("article 8(2)")],
      id: "chosen",
      todo: {
        de: "Festlegen, wer das übernimmt",
        en: "Pick who does it",
        es: "Elegir quién se encarga",
        fr: "Choisir qui s’en charge",
        it: "Scegliere chi se ne occupa",
        pl: "Wybrać, kto się tym zajmie",
        pt: "Escolher quem trata disso",
      },
      words: {
        de: "Genug Leute benennen, für die Größe und das Risiko des Betriebs",
        en: "Enough people named for it, for the size and the risks of the place",
        es: "Suficientes personas elegidas, según el tamaño y los riesgos del lugar",
        fr: "Assez de personnes désignées, selon la taille et les risques du lieu",
        it: "Abbastanza persone designate, secondo le dimensioni e i rischi del luogo",
        pl: "Wystarczająca liczba wyznaczonych osób, zależnie od wielkości i ryzyka",
        pt: "Pessoas suficientes designadas, segundo o tamanho e os riscos do local",
      },
    },
    {
      by: "company",
      everyMonths: 6,
      for: inFrance,
      from: [{ article: "R4227-39", text: FRANCE_FIRE_DRILLS.id }],
      id: "france-drills",
      todo: {
        de: "Feuer üben",
        en: "Practice a fire",
        es: "Hacer un simulacro",
        fr: "Faire un exercice incendie",
        it: "Fare una prova antincendio",
        pl: "Przećwiczyć pożar",
        pt: "Fazer um simulacro",
      },
      words: {
        de: "In Frankreich, wo eine Brandschutzordnung Pflicht ist: alle 6 Monate eine Übung",
        en: "In France, where fire instructions are mandatory, a drill every 6 months",
        es: "En Francia, donde es obligatorio un protocolo de incendios, un simulacro cada 6 meses",
        fr: "En France, là où la consigne incendie est obligatoire, un exercice tous les 6 mois",
        it: "In Francia, dove le istruzioni antincendio sono obbligatorie, una prova ogni 6 mesi",
        pl: "We Francji, tam gdzie instrukcja przeciwpożarowa jest obowiązkowa: ćwiczenie co 6 miesięcy",
        pt: "Em França, onde as instruções de incêndio são obrigatórias, um simulacro a cada 6 meses",
      },
    },
  ],
  id: "eu-first-aid",
  languages: UNION_LANGUAGES,
  name: {
    de: "Erste Hilfe und Brandschutz",
    en: "First aid and fire",
    es: "Primeros auxilios e incendios",
    fr: "Premiers secours et incendie",
    it: "Primo soccorso e antincendio",
    pl: "Pierwsza pomoc i ochrona przeciwpożarowa",
    pt: "Primeiros socorros e incêndios",
  },
  places: [{ country: "EU" }],
  subject: "firstAid",
  texts: [
    SAFETY_DIRECTIVE,
    GERMANY_PREVENTION,
    SPAIN_SAFETY,
    FRANCE_FIRST_AID,
    FRANCE_FIRE_DRILLS,
    ITALY_SAFETY,
    ITALY_FIRST_AID,
    POLAND_LABOR_CODE,
    PORTUGAL_SAFETY,
  ],
  when: {
    again: [
      { for: inGermany, from: [germany("§ 26(3)")], months: 24 },
      { for: inItaly, from: [italy("articolo 3")], months: 36 },
    ],
    words: {
      de: "Die Richtlinie nennt keinen Abstand. Ersthelfende in Deutschland in der Regel alle 2 Jahre, in Italien alle 3.",
      en: "The directive gives no interval. First-aiders in Germany usually again every 2 years, and in Italy every 3.",
      es: "La directiva no dice cada cuánto. Quien da primeros auxilios en Alemania, por lo general cada 2 años, y en Italia cada 3.",
      fr: "La directive ne fixe pas de rythme. Les secouristes en Allemagne, en général tous les 2 ans, et en Italie tous les 3 ans.",
      it: "La direttiva non dice ogni quanto. Gli addetti in Germania di solito ogni 2 anni, in Italia ogni 3.",
      pl: "Dyrektywa nie podaje częstotliwości. Osoby udzielające pierwszej pomocy w Niemczech zwykle co 2 lata, we Włoszech co 3.",
      pt: "A diretiva não diz de quanto em quanto tempo. Socorristas na Alemanha, em regra, a cada 2 anos, e em Itália a cada 3.",
    },
  },
  who: {
    conditions: [],
    from: [source("article 8"), germany("§ 26(1)")],
    people: {
      de: "Die Personen, die der Betrieb dafür benennt",
      en: "The people the company picks for it",
      es: "Las personas que la empresa elige",
      fr: "Les personnes que l’entreprise désigne",
      it: "Le persone che l’azienda sceglie",
      pl: "Osoby, które firma wyznaczy",
      pt: "As pessoas que a empresa escolhe",
    },
    words: {
      de: "Jeder Betrieb, passend zu Größe und Risiko. In Deutschland ab 2 Anwesenden mindestens eine Person für Erste Hilfe. In Frankreich gilt es für gefährliche Werkstätten und große Baustellen.",
      en: "Every company, by its size and its risks. In Germany, one first-aider as soon as 2 people are there. In France, dangerous workshops and big building sites.",
      es: "Toda empresa, según su tamaño y sus riesgos. En Alemania, una persona de primeros auxilios desde que hay 2 presentes. En Francia, talleres peligrosos y obras grandes.",
      fr: "Toute entreprise, selon sa taille et ses risques. En Allemagne, un secouriste dès 2 personnes présentes. En France, les ateliers dangereux et les grands chantiers.",
      it: "Ogni azienda, secondo le dimensioni e i rischi. In Germania, un addetto al primo soccorso già con 2 persone presenti. In Francia, officine pericolose e grandi cantieri.",
      pl: "Każda firma, zależnie od wielkości i ryzyka. W Niemczech jedna osoba od pierwszej pomocy już przy 2 obecnych. We Francji niebezpieczne warsztaty i duże budowy.",
      pt: "Todas as empresas, segundo o tamanho e os riscos. Na Alemanha, um socorrista logo que há 2 pessoas presentes. Em França, oficinas perigosas e obras grandes.",
    },
  },
});
