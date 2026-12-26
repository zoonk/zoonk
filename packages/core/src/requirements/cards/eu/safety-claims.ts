import { type LawCard, type LawGroup, type OfficialText } from "../../requirement-contract";
import { SPAIN_FINES, SPAIN_SAFETY } from "../es/safety-texts";
import { FRANCE_FINES, FRANCE_SAFETY_WHEN } from "../fr/safety-texts";
import { NOT_READ } from "../unsaid";
import { ITALY_SAFETY } from "./italy-texts";
import { FRANCE, ITALY, POLAND, PORTUGAL, SPAIN } from "./places";
import { POLAND_LABOR_CODE, POLAND_SAFETY } from "./poland-texts";
import { WHEN_NEEDED } from "./words";

type First = LawGroup["first"][number];

export const cite = (text: OfficialText, article: string) => ({ article, text: text.id });

/** Of every training on safety there. Whoever's own rule names a fine puts it before these. */
export const SAFETY_COST: LawCard["cost"] = [
  {
    for: SPAIN,
    from: [cite(SPAIN_FINES, "art. 12.8 y 40.2.b")],
    kind: "says",
    words: {
      de: "2.451 bis 49.180 € Bußgeld, und mehr bei einem sehr schweren Verstoß.",
      en: "A fine of €2,451 to €49,180, and more when the offense is very serious.",
      es: "Multa de 2.451 a 49.180 €, y más si la infracción es muy grave.",
      fr: "Une amende de 2 451 à 49 180 €, et plus si l’infraction est très grave.",
      it: "Multa da 2.451 a 49.180 €, e di più se l’infrazione è molto grave.",
      pl: "Kara od 2451 do 49 180 €, a przy bardzo poważnym naruszeniu więcej.",
      pt: "Multa de 2451 a 49 180 €, e mais se a infração for muito grave.",
    },
  },
  {
    for: FRANCE,
    from: [cite(FRANCE_FINES, "L4741-1")],
    kind: "says",
    words: {
      de: "10.000 € für jede betroffene Person, wenn die Firmenleitung selbst schuld ist. Beim zweiten Mal mehr.",
      en: "€10,000 for each worker concerned, when it’s the employer’s own fault. A second time costs more.",
      es: "10.000 € por cada persona afectada, si la culpa es de la propia dirección. La segunda vez cuesta más.",
      fr: "10 000 € par travailleur concerné, si c’est la faute personnelle de l’employeur. La récidive coûte plus.",
      it: "10.000 € per ogni lavoratore interessato, se la colpa è del datore di lavoro. La seconda volta costa di più.",
      pl: "10 000 € za każdą osobę, której to dotyczy, jeśli to wina samego pracodawcy. Za drugim razem więcej.",
      pt: "10 000 € por cada trabalhador em causa, se a culpa for do próprio empregador. À segunda vez custa mais.",
    },
  },
  {
    for: POLAND,
    from: [cite(POLAND_LABOR_CODE, "art. 283 § 1")],
    kind: "says",
    words: {
      de: "2.000 bis 60.000 zł Geldstrafe für die verantwortliche Person.",
      en: "A fine of 2,000 to 60,000 zł for whoever is responsible.",
      es: "Multa de 2.000 a 60.000 zł para la persona responsable.",
      fr: "Une amende de 2 000 à 60 000 zł pour la personne responsable.",
      it: "Multa da 2.000 a 60.000 zł per la persona responsabile.",
      pl: "Grzywna od 2000 do 60 000 zł dla osoby odpowiedzialnej.",
      pt: "Multa de 2000 a 60 000 zł para a pessoa responsável.",
    },
  },
  NOT_READ,
];

/** Where a country's rule on one danger gives no day, its rule on every job does. */
export const AS_EVERY_JOB: First[] = [
  {
    countedFrom: "newRole",
    for: SPAIN,
    from: [cite(SPAIN_SAFETY, "art. 19.1")],
    kind: "says",
    limits: [{ days: 0 }],
  },
  {
    countedFrom: "newRole",
    for: FRANCE,
    from: [cite(FRANCE_SAFETY_WHEN, "R4141-2")],
    kind: "says",
    limits: [{ days: 0 }],
  },
  {
    countedFrom: "newRole",
    for: ITALY,
    from: [cite(ITALY_SAFETY, "art. 37, comma 4")],
    kind: "says",
    limits: [{ days: 0 }],
  },
  {
    countedFrom: "newRole",
    for: POLAND,
    from: [cite(POLAND_SAFETY, "§ 11 ust. 1 i 6")],
    kind: "says",
    limits: [{ days: 0 }],
  },
];

/** Spain's law on every job, for the decrees that give no number of their own. */
export const SPAIN_WHEN_NEEDED: LawGroup["again"][number] = {
  for: SPAIN,
  from: [cite(SPAIN_SAFETY, "art. 19.1")],
  kind: "says",
  months: "inWords",
  words: WHEN_NEEDED,
};

/** What Portugal calls an offense. The amounts are in another law. */
export function portugalSerious(from: { article: string; text: string }): LawCard["cost"][number] {
  return {
    for: PORTUGAL,
    from: [from],
    kind: "says",
    words: {
      de: "Es gilt als schwerer Verstoß. Die Beträge haben wir noch nicht gelesen.",
      en: "It counts as a serious offense. We haven’t read the amounts yet.",
      es: "Cuenta como infracción grave. Aún no hemos leído los importes.",
      fr: "C’est une infraction grave. Nous n’avons pas encore lu les montants.",
      it: "È un’infrazione grave. Non abbiamo ancora letto gli importi.",
      pl: "To poważne naruszenie. Kwot jeszcze nie przeczytaliśmy.",
      pt: "Conta como contraordenação grave. Ainda não lemos os valores.",
    },
  };
}
