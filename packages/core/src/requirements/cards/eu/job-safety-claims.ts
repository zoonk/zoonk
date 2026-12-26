import { type LawCard } from "../../requirement-contract";
import { GERMANY_PREVENTION, GERMANY_PREVENTION_GUIDE } from "../de/safety-texts";
import { SPAIN_SAFETY } from "../es/safety-texts";
import { PORTUGAL_SAFETY } from "../pt/safety-texts";
import { NOT_READ, silent } from "../unsaid";
import { ITALY_FINES, ITALY_SAFETY, ITALY_SAFETY_HOURS } from "./italy-texts";
import { GERMANY, ITALY, POLAND, PORTUGAL, SPAIN } from "./places";
import { POLAND_SAFETY, POLAND_SAFETY_RECORD } from "./poland-texts";
import { SAFETY_COST, cite, portugalSerious } from "./safety-claims";

/** Italy’s law on all of it, so its fine isn’t one for every danger’s own article. */
export const ITALY_COST: LawCard["cost"][number] = {
  for: ITALY,
  from: [cite(ITALY_FINES, "art. 55, comma 5, lettera c)")],
  kind: "says",
  words: {
    de: "Zwei bis vier Monate Haft oder eine Geldstrafe. Den heutigen Betrag haben wir noch nicht gelesen.",
    en: "Two to four months of arrest, or a fine. We haven’t read today’s amount yet.",
    es: "De dos a cuatro meses de arresto o una multa. Aún no hemos leído la cantidad de hoy.",
    fr: "Deux à quatre mois d’arrêts, ou une amende. Nous n’avons pas encore lu le montant actuel.",
    it: "Arresto da due a quattro mesi o ammenda. Non abbiamo ancora letto l’importo di oggi.",
    pl: "Od dwóch do czterech miesięcy aresztu albo grzywna. Dzisiejszej kwoty jeszcze nie przeczytaliśmy.",
    pt: "Dois a quatro meses de prisão ou uma multa. Ainda não lemos o valor de hoje.",
  },
};

/** The same in an office and anywhere else. */
export const JOB_SAFETY_COST: LawCard["cost"] = [
  ITALY_COST,
  portugalSerious(cite(PORTUGAL_SAFETY, "artigo 20.º, n.º 6")),
  ...SAFETY_COST,
];

export const SAFETY_KEEPS: LawCard["proof"]["keeps"] = [
  {
    fields: ["content", "date", "personName"],
    for: GERMANY,
    from: [
      cite(GERMANY_PREVENTION, "§ 4 Abs. 1"),
      cite(GERMANY_PREVENTION_GUIDE, "2.3.1, Dokumentation"),
    ],
    kind: "says",
    words: {
      de: "Jede Unterweisung wird dokumentiert, ohne feste Form. Nur bei Chemikalien und Krankheitserregern unterschreiben alle.",
      en: "Every talk goes on record, in any form. Only for chemicals and germs do people sign.",
      es: "Cada instrucción queda por escrito, en cualquier forma. Solo con productos químicos y gérmenes se firma.",
      fr: "Chaque instruction est consignée, sous n’importe quelle forme. On ne signe que pour les produits chimiques et les germes.",
      it: "Ogni istruzione va documentata, in qualsiasi forma. Si firma solo per sostanze chimiche e germi.",
      pl: "Każdy instruktaż trzeba udokumentować w dowolnej formie. Podpis jest wymagany tylko przy chemikaliach i zarazkach.",
      pt: "Cada instrução fica registada, em qualquer formato. Só se assina com produtos químicos e germes.",
    },
  },
  {
    fields: ["date", "personName", "personSignature"],
    for: POLAND,
    from: [
      cite(POLAND_SAFETY_RECORD, "§ 12 ust. 1"),
      cite(POLAND_SAFETY_RECORD, "§ 12 ust. 3"),
      cite(POLAND_SAFETY, "§ 16 ust. 1 i 3"),
    ],
    kind: "says",
    words: {
      de: "Die Karte der ersten Einweisung, auf Papier oder elektronisch bestätigt von der Person und ihrer Führungskraft, und eine Kopie jedes späteren Zeugnisses. Beides in der Personalakte.",
      en: "The card of the first training, confirmed on paper or electronically by the person and their manager, and a copy of each later certificate. Both go in the person’s file.",
      es: "La ficha de la primera formación, confirmada en papel o de forma electrónica por la persona y su responsable, y una copia de cada certificado posterior. Las dos en su expediente.",
      fr: "La fiche de la première formation, confirmée sur papier ou par voie électronique par la personne et son responsable, et une copie de chaque certificat suivant. Les deux dans son dossier.",
      it: "La scheda della prima formazione, confermata su carta o in formato elettronico dalla persona e dal responsabile, e una copia di ogni attestato successivo. Entrambe nel suo fascicolo.",
      pl: "Karta szkolenia wstępnego, potwierdzona na papierze lub elektronicznie przez pracownika i kierownika, oraz odpis każdego późniejszego zaświadczenia. Oba w aktach osobowych.",
      pt: "A ficha da primeira formação, confirmada em papel ou por via eletrónica pela pessoa e pela chefia, e uma cópia de cada certificado seguinte. As duas no processo da pessoa.",
    },
  },
  {
    fields: ["personName", "date", "hours"],
    for: ITALY,
    from: [cite(ITALY_SAFETY_HOURS, "parte I, 6"), cite(ITALY_SAFETY, "art. 37, comma 5")],
    kind: "says",
    words: {
      de: "Das Zeugnis des Kurses. Praktische Übungen stehen außerdem in einem eigenen Verzeichnis.",
      en: "The course’s certificate. Practice also goes in a register of its own.",
      es: "El certificado del curso. Las prácticas van además en un registro propio.",
      fr: "L’attestation de la formation. Les exercices pratiques vont aussi dans un registre à part.",
      it: "L’attestato del corso. L’addestramento va anche in un registro apposito.",
      pl: "Zaświadczenie z kursu. Ćwiczenia praktyczne wpisuje się też do osobnego rejestru.",
      pt: "O certificado do curso. A prática vai também num registo próprio.",
    },
  },
  { ...silent(SPAIN_SAFETY), for: SPAIN },
  { ...silent(PORTUGAL_SAFETY), for: PORTUGAL },
  NOT_READ,
];

/** Every record of a card with this is kept as long as Italy’s own course asks. */
export const SAFETY_KEEP_FOR: LawCard["proof"]["keepFor"] = [
  {
    after: "training",
    for: ITALY,
    from: [cite(ITALY_SAFETY_HOURS, "parte I, 7")],
    kind: "says",
    words: {
      de: "Die ganze Kursakte, wenn eure Firma den Kurs selbst gibt.",
      en: "The course’s whole file, when your company gives the course itself.",
      es: "El expediente completo del curso, si lo da tu propia empresa.",
      fr: "Tout le dossier de la formation, quand votre entreprise la donne elle-même.",
      it: "L’intero fascicolo del corso, quando lo svolge la vostra azienda.",
      pl: "Cała dokumentacja kursu, gdy firma prowadzi go sama.",
      pt: "Todo o processo do curso, quando é a própria empresa a dá-lo.",
    },
    years: 10,
  },
  NOT_READ,
];
