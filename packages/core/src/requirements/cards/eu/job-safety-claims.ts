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
    de: "Zwei bis vier Monate Haft oder 1.200 bis 5.200 € Geldstrafe.",
    en: "Two to four months of arrest, or a fine of €1,200 to €5,200.",
    es: "De dos a cuatro meses de arresto o una multa de 1.200 a 5.200 €.",
    fr: "Deux à quatre mois d’arrêts, ou une amende de 1 200 à 5 200 €.",
    it: "Arresto da due a quattro mesi o ammenda da 1.200 a 5.200 €.",
    pl: "Od dwóch do czterech miesięcy aresztu albo grzywna od 1200 do 5200 €.",
    pt: "Dois a quatro meses de prisão ou multa de 1200 a 5200 €.",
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
      de: "Jede Unterweisung wird dokumentiert. Form und Unterschrift schreibt die Regel nicht vor.",
      en: "Every talk goes on record. The rule sets no form, and asks for no signature.",
      es: "Cada instrucción queda por escrito. La norma no fija la forma ni pide firma.",
      fr: "Chaque instruction est consignée. La règle ne fixe pas de forme et ne demande pas de signature.",
      it: "Ogni istruzione va documentata. La norma non fissa la forma e non chiede la firma.",
      pl: "Każdy instruktaż trzeba udokumentować. Przepis nie narzuca formy ani podpisu.",
      pt: "Cada instrução fica registada. A regra não fixa a forma nem pede assinatura.",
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
      de: "Die Karte der ersten Einweisung, bestätigt von der Person und ihrer Führungskraft, und eine Kopie jedes späteren Zeugnisses. Beides in der Personalakte.",
      en: "The card of the first training, confirmed by the person and their manager, and a copy of each later certificate. Both go in the person’s file.",
      es: "La ficha de la primera formación, confirmada por la persona y su responsable, y una copia de cada certificado posterior. Las dos en su expediente.",
      fr: "La fiche de la première formation, confirmée par la personne et son responsable, et une copie de chaque certificat suivant. Les deux dans son dossier.",
      it: "La scheda della prima formazione, confermata dalla persona e dal responsabile, e una copia di ogni attestato successivo. Entrambe nel suo fascicolo.",
      pl: "Karta szkolenia wstępnego, potwierdzona przez pracownika i kierownika, oraz odpis każdego późniejszego zaświadczenia. Oba w aktach osobowych.",
      pt: "A ficha da primeira formação, confirmada pela pessoa e pela chefia, e uma cópia de cada certificado seguinte. As duas no processo da pessoa.",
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
