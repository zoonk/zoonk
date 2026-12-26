import { type LawWithoutCourse } from "../../requirement-contract";
import { GERMANY_PREVENTION } from "../de/texts";
import { SPAIN_SAFETY } from "../es/texts";
import { describeLaw } from "../law-without-course";
import {
  FRANCE_SAFETY,
  GERMANY_YOUNG_PEOPLE,
  ITALY_SAFETY_HOURS,
  POLAND_LABOR_CODE,
  PORTUGAL_SAFETY,
} from "./new-texts";
import { ITALY_SAFETY, POLAND_SAFETY, SAFETY_DIRECTIVE } from "./texts";
import { EVERYBODY, UNION_LANGUAGES } from "./words";

const source = (article: string) => ({ article, text: SAFETY_DIRECTIVE.id });
const italy = (article: string) => ({ article, text: ITALY_SAFETY.id });
const italyHours = (article: string) => ({ article, text: ITALY_SAFETY_HOURS.id });
const poland = (article: string) => ({ article, text: POLAND_SAFETY.id });
const inGermany = { places: [{ country: "DE" }] };
const inItaly = { places: [{ country: "IT" }] };
const inPoland = { places: [{ country: "PL" }] };

export const euJobSafety: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [
        source("article 12"),
        { article: "artículo 19", text: SPAIN_SAFETY.id },
        { article: "L4141-2", text: FRANCE_SAFETY.id },
        { article: "artigo 20.º", text: PORTUGAL_SAFETY.id },
      ],
      id: "job",
      who: {
        de: "Jemand, der den Arbeitsplatz kennt, im Betrieb oder von einem Dienst",
        en: "Somebody who knows the job, from the company or from a safety service",
        es: "Alguien que conoce el puesto, de la empresa o de un servicio de prevención",
        fr: "Une personne qui connaît le poste, de l’entreprise ou d’un service de prévention",
        it: "Chi conosce il posto di lavoro, dell’azienda o di un servizio di prevenzione",
        pl: "Osoba, która zna stanowisko, z firmy lub ze służby BHP",
        pt: "Alguém que conhece o posto, da empresa ou de um serviço de segurança",
      },
      words: {
        de: "Was am eigenen Arbeitsplatz gefährlich ist, und wie man sich schützt",
        en: "What’s dangerous in each person’s own job, and how to stay safe",
        es: "Qué es peligroso en el puesto de cada persona, y cómo protegerse",
        fr: "Les dangers du poste de chacun, et comment s’en protéger",
        it: "I pericoli del posto di lavoro di ognuno, e come proteggersi",
        pl: "Zagrożenia na stanowisku danej osoby i jak się chronić",
        pt: "O que é perigoso no posto de cada pessoa, e como se proteger",
      },
    },
    {
      by: "person",
      for: inItaly,
      from: [italy("articolo 37, comma 7-ter")],
      id: "italy-supervisors",
      who: {
        de: "Eine zugelassene Schule, vor Ort",
        en: "An accredited school, in person",
        es: "Una escuela acreditada, presencial",
        fr: "Un organisme agréé, en présentiel",
        it: "Un soggetto formatore accreditato, in presenza",
        pl: "Akredytowana szkoła, na miejscu",
        pt: "Uma entidade acreditada, presencial",
      },
      words: {
        de: "In Italien: ein eigener Kurs für Vorgesetzte, alle 2 Jahre",
        en: "In Italy, a course of their own for supervisors, every 2 years",
        es: "En Italia, un curso propio para supervisores, cada 2 años",
        fr: "En Italie, une formation à part pour les chefs d’équipe, tous les 2 ans",
        it: "In Italia, un corso a parte per i preposti, ogni 2 anni",
        pl: "We Włoszech: osobny kurs dla przełożonych, co 2 lata",
        pt: "Em Itália, um curso próprio para chefias, a cada 2 anos",
      },
    },
    {
      by: "person",
      for: inGermany,
      from: [{ article: "§ 29(2)", text: GERMANY_YOUNG_PEOPLE.id }],
      id: "germany-under-18",
      who: {
        de: "Der Arbeitgeber",
        en: "The employer",
        es: "La empresa",
        fr: "L’employeur",
        it: "Il datore di lavoro",
        pl: "Pracodawca",
        pt: "O empregador",
      },
      words: {
        de: "In Deutschland: Jugendliche unter 18, mindestens jedes halbe Jahr",
        en: "In Germany, people under 18, at least every 6 months",
        es: "En Alemania, menores de 18, al menos cada 6 meses",
        fr: "En Allemagne, les moins de 18 ans, au moins tous les 6 mois",
        it: "In Germania, i minori di 18 anni, almeno ogni 6 mesi",
        pl: "W Niemczech: osoby poniżej 18 lat, co najmniej co 6 miesięcy",
        pt: "Na Alemanha, menores de 18 anos, pelo menos a cada 6 meses",
      },
    },
  ],
  id: "eu-job-safety",
  languages: UNION_LANGUAGES,
  name: {
    de: "Arbeitsschutz am eigenen Platz",
    en: "Safety in each job",
    es: "Seguridad en cada puesto",
    fr: "Sécurité à chaque poste",
    it: "Sicurezza sul lavoro per ogni mansione",
    pl: "BHP na każdym stanowisku",
    pt: "Segurança no trabalho em cada posto",
  },
  online: {
    from: [italy("articolo 37, comma 7-ter"), poland("§ 15(1)")],
    words: {
      de: "Zum Teil. Es geht um den eigenen Arbeitsplatz, und den sieht kein Bildschirm. In Italien und Polen findet einiges vor Ort statt.",
      en: "In part. It’s about each person’s own job, which no screen can see. Italy and Poland want some of it in person.",
      es: "En parte. Trata del puesto de cada persona, y eso no lo ve ninguna pantalla. Italia y Polonia piden una parte presencial.",
      fr: "En partie. Il s’agit du poste de chacun, qu’aucun écran ne voit. L’Italie et la Pologne en veulent une partie en présentiel.",
      it: "In parte. Riguarda il posto di ognuno, che nessuno schermo vede. L’Italia e la Polonia ne vogliono una parte in presenza.",
      pl: "Częściowo. Chodzi o stanowisko danej osoby, a tego nie widzi żaden ekran. Włochy i Polska wymagają części na miejscu.",
      pt: "Em parte. Trata do posto de cada pessoa, e isso nenhum ecrã vê. A Itália e a Polónia querem uma parte presencial.",
    },
  },
  places: [{ country: "EU" }],
  subject: "jobSafety",
  texts: [
    SAFETY_DIRECTIVE,
    SPAIN_SAFETY,
    GERMANY_PREVENTION,
    GERMANY_YOUNG_PEOPLE,
    FRANCE_SAFETY,
    ITALY_SAFETY,
    ITALY_SAFETY_HOURS,
    POLAND_LABOR_CODE,
    POLAND_SAFETY,
    PORTUGAL_SAFETY,
  ],
  time: {
    minimum: [{ for: inItaly, from: [italyHours("parte II, 2.1")], minutes: 480 }],
    words: {
      de: "Die Richtlinie legt keine Stundenzahl fest. Italien schon: 8, 12 oder 16 Stunden, je nach Risiko der Branche.",
      en: "The directive sets no hours. Italy does: 8, 12 or 16, by how risky the trade is.",
      es: "La directiva no fija horas. Italia sí: 8, 12 o 16, según el riesgo del sector.",
      fr: "La directive ne fixe pas de durée. L’Italie, si : 8, 12 ou 16 heures, selon le risque du secteur.",
      it: "La direttiva non fissa un numero di ore. L’Italia sì: 8, 12 o 16, secondo il rischio del settore.",
      pl: "Dyrektywa nie określa liczby godzin. Włochy tak: 8, 12 lub 16, zależnie od ryzyka w branży.",
      pt: "A diretiva não define horas. A Itália define: 8, 12 ou 16, segundo o risco do setor.",
    },
  },
  when: {
    again: [
      { for: inGermany, from: [{ article: "§ 4(1)", text: GERMANY_PREVENTION.id }], months: 12 },
      { for: inItaly, from: [italyHours("aggiornamento")], months: 60 },
      { for: inPoland, from: [poland("§ 15(1)")], months: 36 },
      { from: [source("article 12(1)")], months: "companySets" },
    ],
    first: [
      {
        countedFrom: "newRole",
        days: 0,
        from: [source("article 12(1)"), { article: "art. 237³ § 2", text: POLAND_LABOR_CODE.id }],
      },
    ],
    onChange: [
      {
        from: [source("article 12(1)")],
        words: {
          de: "Neue Aufgabe, neues Gerät oder neue Technik",
          en: "A new job, new equipment or a new way of working",
          es: "Un puesto nuevo, un equipo nuevo o una forma nueva de trabajar",
          fr: "Un nouveau poste, un nouvel équipement ou une nouvelle technique",
          it: "Una nuova mansione, una nuova attrezzatura o una nuova tecnica",
          pl: "Nowe stanowisko, nowy sprzęt lub nowa technika",
          pt: "Um posto novo, um equipamento novo ou uma técnica nova",
        },
      },
    ],
    words: {
      de: "Vor der ersten Aufgabe und bei jeder Änderung. In Deutschland jedes Jahr, in Italien alle 5 Jahre, in Polen je nach Stelle alle 1 bis 6 Jahre.",
      en: "Before starting a job, and when it changes. Every year in Germany, every 5 in Italy, and every 1 to 6 in Poland, by the job.",
      es: "Antes de empezar en un puesto, y cuando cambia. Cada año en Alemania, cada 5 en Italia y cada 1 a 6 en Polonia, según el puesto.",
      fr: "Avant de prendre un poste, et quand il change. Chaque année en Allemagne, tous les 5 ans en Italie, et tous les 1 à 6 ans en Pologne selon le poste.",
      it: "Prima di iniziare una mansione, e quando cambia. Ogni anno in Germania, ogni 5 anni in Italia e ogni 1-6 anni in Polonia, secondo il posto.",
      pl: "Przed rozpoczęciem pracy na stanowisku i gdy się ono zmienia. W Niemczech co roku, we Włoszech co 5 lat, w Polsce co 1–6 lat, zależnie od stanowiska.",
      pt: "Antes de começar num posto, e quando ele muda. Todos os anos na Alemanha, a cada 5 em Itália e a cada 1 a 6 na Polónia, segundo o posto.",
    },
  },
  who: {
    conditions: [{ otherWorkThan: ["office"] }],
    from: [source("article 12(1)")],
    people: EVERYBODY,
    words: {
      de: "Jeder Betrieb, egal wie groß. Jedes Land regelt es selbst: Wir haben Deutschland, Frankreich, Italien, Polen, Portugal und Spanien gelesen.",
      en: "Every company, of any size. Each country has its own law on it: we read the ones of France, Germany, Italy, Poland, Portugal and Spain.",
      es: "Toda empresa, de cualquier tamaño. Cada país tiene su propia ley: leímos las de Alemania, España, Francia, Italia, Polonia y Portugal.",
      fr: "Toute entreprise, quelle que soit sa taille. Chaque pays a sa loi : nous avons lu celles de l’Allemagne, de l’Espagne, de la France, de l’Italie, de la Pologne et du Portugal.",
      it: "Ogni azienda, di qualsiasi dimensione. Ogni Paese ha la sua legge: abbiamo letto quelle di Francia, Germania, Italia, Polonia, Portogallo e Spagna.",
      pl: "Każda firma, niezależnie od wielkości. Każdy kraj ma własne przepisy: przeczytaliśmy te z Francji, Hiszpanii, Niemiec, Polski, Portugalii i Włoch.",
      pt: "Todas as empresas, de qualquer tamanho. Cada país tem a sua lei: lemos as da Alemanha, Espanha, França, Itália, Polónia e Portugal.",
    },
  },
});
